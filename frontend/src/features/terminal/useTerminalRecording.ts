import type useTerminalState from './useTerminalState';

import { message as uiMessage } from '../../i18n/messages.ts';
import { useMessageState } from '../../i18n/useMessageState.ts';
import { eventError } from '../../lib/errors.ts';
import { useEffect, useState } from 'react';
import {
  ExportTerminalBuffer,
  StartTerminalLog,
  StartTerminalRecording,
  PauseTerminalLog,
  FinishTerminalLog,
  GetTerminalLogStatus,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type { TerminalLogStatus } from '../../../bindings/github.com/Sanjeever/termquay/internal/ssh/models';

export default function useTerminalRecording(view: ReturnType<typeof useTerminalState>) {
  const { id, visible, reportError, clearError, connected, terminal } = view;
  const [logError, setLogError] = useMessageState('');
  const [logErrorDismissed, setLogErrorDismissed] = useState(false);
  const [logConfirm, setLogConfirm] = useState(false);
  const [log, setLog] = useState<TerminalLogStatus>();
  const [logFormat, setLogFormat] = useState('asciicast');
  const [playback, setPlayback] = useState<'file' | 'current'>();
  const [logBusy, setLogBusy] = useState(false);
  const [recordingStarted, setRecordingStarted] = useState(0);
  const [recordingElapsed, setRecordingElapsed] = useState(0);
  useEffect(() => {
    if (!recordingStarted || !log?.recording || !connected || !visible) return;
    const update = () => setRecordingElapsed(Math.floor((Date.now() - recordingStarted) / 1000));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [recordingStarted, log?.recording, connected, visible]);
  async function startLog(format = logFormat) {
    if (logBusy) return;
    setLogBusy(true);
    clearError('log');
    setLogErrorDismissed(false);
    try {
      const value = await (format === 'asciicast'
        ? StartTerminalRecording(id)
        : StartTerminalLog(id));
      if (value.directory) {
        if (!log?.directory || log.finished || value.directory !== log.directory) {
          setRecordingStarted(Date.now());
          setRecordingElapsed(0);
        }
        setLog(value);
        setLogError('');
        setLogConfirm(false);
      }
    } catch (e) {
      reportError('log', e);
    } finally {
      setLogBusy(false);
    }
  }
  async function finishLog() {
    if (logBusy) return;
    setLogBusy(true);
    clearError('log');
    try {
      const value = await FinishTerminalLog(id);
      setLog(value);
      setLogError(
        eventError(value)
          ? uiMessage('terminal:recordingStopped', { value1: eventError(value) })
          : '',
      );
      setLogErrorDismissed(false);
    } catch (e) {
      reportError('log', e);
    } finally {
      setLogBusy(false);
    }
  }
  const [keywordOpen, setKeywordOpen] = useState(false);
  const [keyword, setKeyword] = useState('');
  async function exportBuffer() {
    clearError('export');
    try {
      const buffer = terminal.current?.buffer.active;
      if (!buffer) return;
      const lines: string[] = [];
      for (let y = 0; y < buffer.length; y++)
        lines.push(buffer.getLine(y)?.translateToString(true) || '');
      await ExportTerminalBuffer(lines.join('\n'));
      clearError('export');
    } catch (e) {
      reportError('export', e);
    }
  }
  async function pauseLog() {
    if (logBusy) return;
    setLogBusy(true);
    clearError('log');
    try {
      const value = await PauseTerminalLog(id);
      setLog(value);
      setLogError(
        eventError(value)
          ? uiMessage('terminal:recordingStopped', { value1: eventError(value) })
          : '',
      );
      setLogErrorDismissed(false);
      clearError('log');
    } catch (e) {
      reportError('log', e);
    } finally {
      setLogBusy(false);
    }
  }
  useEffect(() => {
    if (!log?.recording || !connected) return;
    let ended = false;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const value = await GetTerminalLogStatus(id);
        if (!ended) {
          setLog(value);
          setLogError(
            eventError(value)
              ? uiMessage('terminal:logRecordingStopped', { value1: eventError(value) })
              : '',
          );
          if (!value.error) setLogErrorDismissed(false);
        }
      } catch (e) {
        if (!ended) setLogError(e);
      } finally {
        if (!ended) timer = setTimeout(load, 2000);
      }
    }
    timer = setTimeout(load, 2000);
    return () => {
      ended = true;
      clearTimeout(timer);
    };
  }, [id, log?.recording, connected, setLogError]);
  return {
    logError,
    logErrorDismissed,
    setLogErrorDismissed,
    logConfirm,
    setLogConfirm,
    log,
    setLog,
    logFormat,
    setLogFormat,
    playback,
    setPlayback,
    logBusy,
    recordingElapsed,
    startLog,
    finishLog,
    keywordOpen,
    setKeywordOpen,
    keyword,
    setKeyword,
    exportBuffer,
    pauseLog,
  };
}
