import { message as uiMessage } from '../../i18n/messages.ts';
import { useMessageState } from '../../i18n/useMessageState.ts';
import { useTranslation } from 'react-i18next';
import { eventError } from '../../lib/errors.ts';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ReadRemoteLog,
  ListLogViewPresets,
  SaveLogViewPreset,
  DeleteLogViewPreset,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type {
  RemoteLogSlice,
  LogViewPreset,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import {
  defaultLogViewOptions,
  retainLogTail,
  type LogViewOptions,
  type LogViewResult,
} from './logView';

export default function useRemoteLog({
  workspace,
  path,
  visible,
  onClose,
}: {
  workspace: string;
  path: string;
  visible: boolean;
  onClose(): void;
}) {
  useTranslation();
  const [slice, setSlice] = useState<RemoteLogSlice>();
  const [follow, setFollow] = useState(false);
  const [error, setError] = useMessageState('');
  const [busy, setBusy] = useState(false);
  const [options, setOptions] = useState<LogViewOptions>(defaultLogViewOptions);
  const [view, setView] = useState<LogViewResult>();
  const [filterError, setFilterError] = useMessageState('');
  const [filtering, setFiltering] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const scrolling = useRef(autoScroll);
  scrolling.current = autoScroll;
  const [unread, setUnread] = useState(0);
  const [unreadBytes, setUnreadBytes] = useState(0);
  const [trimmed, setTrimmed] = useState(false);
  const [presets, setPresets] = useState<LogViewPreset[]>([]);
  const [presetID, setPresetID] = useState('');
  const [presetName, setPresetName] = useState('');
  const [presetError, setPresetError] = useMessageState('');
  const [savingPreset, setSavingPreset] = useState(false);
  const [deletingPreset, setDeletingPreset] = useState(false);
  const worker = useRef<Worker>();
  const active = useRef(visible);
  active.current = visible;
  const current = useRef(slice);
  current.current = slice;
  const mounted = useRef(true);
  const pending = useRef<ReturnType<typeof ReadRemoteLog>>();
  const content = useRef<HTMLDivElement>(null);
  const load = useCallback(
    async (kind: 'refresh' | 'older' | 'append') => {
      if (pending.current) return;
      setBusy(true);
      setError('');
      const before = current.current;
      const request = ReadRemoteLog(
        workspace,
        path,
        kind === 'refresh' ? -1 : kind === 'older' ? before?.start || 0 : before?.end || 0,
        kind === 'older',
      );
      pending.current = request;
      try {
        const value = await request;
        if (!mounted.current || pending.current !== request) return;
        if (kind === 'append' && before && !value.reset && value.start === before.end) {
          const retained = retainLogTail(before.content + value.content);
          setSlice({
            ...value,
            start: before.start + retained.removedBytes,
            content: retained.content,
          });
          if (retained.removedBytes) setTrimmed(true);
          if (!scrolling.current && value.content) {
            setUnread((previous) => previous + (value.content.match(/\n/g)?.length || 0));
            setUnreadBytes((previous) => previous + value.end - value.start);
          }
        } else {
          const retained = retainLogTail(value.content);
          setSlice({
            ...value,
            start: value.start + retained.removedBytes,
            content: retained.content,
          });
          setTrimmed(retained.removedBytes > 0);
          setUnread(0);
          setUnreadBytes(0);
          if (kind === 'older') setAutoScroll(false);
        }
      } catch (e) {
        if (mounted.current && active.current && pending.current === request) {
          setError(e);
          setFollow(false);
        }
      } finally {
        if (pending.current === request) {
          pending.current = undefined;
          if (mounted.current) setBusy(false);
        }
      }
    },
    [workspace, path, setError],
  );
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      pending.current?.cancel();
      pending.current = undefined;
      worker.current?.terminate();
    };
  }, [workspace, path]);
  useEffect(() => {
    if (!visible) pending.current?.cancel();
    else if (!current.current) void load('refresh');
  }, [visible, workspace, path, load]);
  useEffect(() => {
    if (!follow || !visible) return;
    const timer = setInterval(() => void load('append'), 2000);
    return () => clearInterval(timer);
  }, [follow, visible, workspace, path, load]);
  useEffect(() => {
    const request = ListLogViewPresets();
    let disposed = false;
    request
      .then((values) => {
        if (!disposed) setPresets(values || []);
      })
      .catch((e) => {
        if (!disposed) setPresetError(e);
      });
    return () => {
      disposed = true;
      request.cancel();
    };
  }, [setPresetError]);
  useEffect(() => {
    if (!visible) {
      worker.current?.terminate();
      worker.current = undefined;
      return;
    }
    let disposed = false,
      inFlight = false;
    let deadline: ReturnType<typeof setTimeout> | undefined;
    setFiltering(true);
    setFilterError('');
    const delay = setTimeout(() => {
      const fail = (message: unknown) => {
        if (disposed) return;
        inFlight = false;
        clearTimeout(deadline);
        worker.current?.terminate();
        worker.current = undefined;
        setView(undefined);
        setFilterError(message);
        setFiltering(false);
      };
      try {
        if (!worker.current)
          worker.current = new Worker(new URL('./logView.worker.ts', import.meta.url), {
            type: 'module',
          });
        worker.current.onmessage = (event: MessageEvent<LogViewResult>) => {
          if (disposed) return;
          inFlight = false;
          clearTimeout(deadline);
          setView(event.data.error ? undefined : event.data);
          setFilterError(
            eventError(event.data)
              ? uiMessage('files:invalidFilterExpression', { value1: eventError(event.data) })
              : '',
          );
          setFiltering(false);
        };
        worker.current.onerror = (event) => {
          event.preventDefault();
          fail(uiMessage('files:couldNotProcessLogs', { value1: event.message }));
        };
        inFlight = true;
        worker.current.postMessage({ content: slice?.content || '', options });
        deadline = setTimeout(
          () => fail(uiMessage('files:logProcessingTimedOutSimplifyTheExpressionOr')),
          1000,
        );
      } catch (e) {
        fail(e);
      }
    }, 150);
    return () => {
      disposed = true;
      clearTimeout(delay);
      clearTimeout(deadline);
      if (inFlight) {
        worker.current?.terminate();
        worker.current = undefined;
      }
    };
  }, [slice?.content, options, visible, setFilterError]);
  useLayoutEffect(() => {
    if (autoScroll && visible && content.current)
      content.current.scrollTop = content.current.scrollHeight;
  }, [view, autoScroll, visible]);
  function resumeScroll() {
    setAutoScroll(true);
    setUnread(0);
    setUnreadBytes(0);
  }
  async function savePreset() {
    setSavingPreset(true);
    setPresetError('');
    try {
      const item = await SaveLogViewPreset({ id: presetID, name: presetName, ...options });
      if (mounted.current) {
        setPresets((previous) => [...previous.filter((value) => value.id !== item.id), item]);
        setPresetID(item.id);
        setPresetName(item.name);
      }
    } catch (e) {
      if (mounted.current) setPresetError(e);
    } finally {
      if (mounted.current) setSavingPreset(false);
    }
  }
  async function deletePreset() {
    if (!deletingPreset) {
      setDeletingPreset(true);
      return;
    }
    setSavingPreset(true);
    setPresetError('');
    try {
      await DeleteLogViewPreset(presetID);
      if (mounted.current) {
        setPresets((previous) => previous.filter((item) => item.id !== presetID));
        setPresetID('');
        setPresetName('');
        setDeletingPreset(false);
      }
    } catch (e) {
      if (mounted.current) setPresetError(e);
    } finally {
      if (mounted.current) setSavingPreset(false);
    }
  }
  return {
    path,
    onClose,
    slice,
    follow,
    setFollow,
    error,
    setError,
    busy,
    options,
    setOptions,
    view,
    filterError,
    filtering,
    autoScroll,
    setAutoScroll,
    unread,
    unreadBytes,
    trimmed,
    presets,
    presetID,
    setPresetID,
    presetName,
    setPresetName,
    presetError,
    setPresetError,
    savingPreset,
    deletingPreset,
    setDeletingPreset,
    content,
    load,
    resumeScroll,
    savePreset,
    deletePreset,
  };
}
