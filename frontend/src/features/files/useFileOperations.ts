import { t as translate } from '../../i18n/index.ts';
import { message as uiMessage } from '../../i18n/messages.ts';
import { Events } from '@wailsio/runtime';
import { useEffect, useRef, useState } from 'react';
import {
  CreateRemoteDirectory,
  CreateRemoteFile,
  RenameRemotePath,
  DeleteRemotePath,
  StartDownloads,
  MoveRemotePaths,
  DeleteRemotePaths,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type { Entry } from '../../../bindings/github.com/Sanjeever/termquay/internal/files/models';
import type {
  DirectorySyncPreview,
  RemotePathResult,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import useFileTree from './useFileTree';
import { inDirectory } from './fileTree';
import {
  CopyRemoteFiles,
  PreviewClipboardPaste,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type { Dispatch, SetStateAction } from 'react';

export default function useFileOperations({
  id,
  readOnly,
  onOpen,
  onDirectory,
  demoDirectories,
  directory,
  setDirectory,
  listView,
  tree,
  selection,
  setSelection,
  setError,
  load,
  refreshDirectory,
  selectedEntries,
  pick,
}: {
  id: string;
  readOnly: boolean;
  onOpen: (entry: Entry, view?: 'text' | 'image') => Promise<void>;
  onDirectory: ((path: string) => void) | undefined;
  demoDirectories: Record<string, Entry[]> | undefined;
  directory: string;
  setDirectory: Dispatch<SetStateAction<string>>;
  listView: boolean;
  tree: ReturnType<typeof useFileTree>;
  selection: string[];
  setSelection: Dispatch<SetStateAction<string[]>>;
  setError: Dispatch<unknown>;
  load: (path: string, historyIndex?: number, showTree?: boolean) => Promise<void>;
  refreshDirectory: (path?: string) => Promise<void>;
  selectedEntries: Entry[];
  pick: (path: string, toggle?: boolean, range?: boolean) => void;
}) {
  const [batch, setBatch] = useState<{ kind: 'download' | 'move' | 'delete'; paths: string[] }>();
  const [results, setResults] = useState<RemotePathResult[]>([]);
  const [action, setAction] = useState<{
    kind: 'mkdir' | 'create' | 'rename' | 'delete';
    path: string;
  }>();
  const [working, setWorking] = useState(false);
  const deletion = useRef<ReturnType<typeof DeleteRemotePaths>>();
  const [deleteProgress, setDeleteProgress] = useState('');
  useEffect(() => {
    const off = Events.On('files:delete-progress', (event) => {
      const value = event.data as { workspace: string; path: string; deleted: number };
      if (value.workspace === id && deletion.current)
        setDeleteProgress(
          translate('files:deletedItems', { value1: value.path, value2: value.deleted }),
        );
    });
    return () => {
      off();
      deletion.current?.cancel();
      deletion.current = undefined;
    };
  }, [id]);
  const [clipboardBusy, setClipboardBusy] = useState(false);
  const [pastePreview, setPastePreview] = useState<DirectorySyncPreview>();
  const [clipboardCopied, setClipboardCopied] = useState(false);
  useEffect(() => {
    const copied = () => setClipboardCopied(true),
      blurred = () => setClipboardCopied(false);
    window.addEventListener('termquay:files-copied', copied);
    window.addEventListener('blur', blurred);
    return () => {
      window.removeEventListener('termquay:files-copied', copied);
      window.removeEventListener('blur', blurred);
    };
  }, []);
  const clipboardRequest = useRef<{ cancel(): unknown }>();
  useEffect(
    () => () => {
      clipboardRequest.current?.cancel();
      clipboardRequest.current = undefined;
    },
    [id],
  );
  const [overwrite, setOverwrite] = useState(false);
  const regular = (entry: Entry) =>
    !entry.directory && !entry.symlink && entry.mode.startsWith('-');
  const copyable = (entry: Entry) => regular(entry) || (entry.directory && !entry.symlink);
  async function fileClipboard(copy: boolean, entry?: Entry, target = directory) {
    if (!copy && readOnly) {
      setError(uiMessage('files:pastingUploadsIsDisabledInFileBrowsingMode'));
      return;
    }
    if (demoDirectories || working || clipboardRequest.current || !directory) return;
    const entries = entry && !selection.includes(entry.path) ? [entry] : selectedEntries;
    if (copy && (!entries.length || !entries.every(copyable))) {
      setError(uiMessage('files:selectRegularFilesUseDirectoryCopyForFolders'));
      return;
    }
    setClipboardBusy(true);
    setError('');
    const request = copy
      ? CopyRemoteFiles(
          id,
          entries
            .filter(
              (entry) =>
                !entries.some(
                  (parent) =>
                    parent.directory &&
                    parent.path !== entry.path &&
                    inDirectory(entry.path, parent.path),
                ),
            )
            .map((entry) => entry.path),
        )
      : PreviewClipboardPaste(id, target, []);
    clipboardRequest.current = request;
    try {
      const result = await request;
      if (copy) window.dispatchEvent(new Event('termquay:files-copied'));
      else if (result && result.id) setPastePreview(result);
    } catch (e) {
      if (clipboardRequest.current === request) setError(e);
    } finally {
      if (clipboardRequest.current === request) {
        clipboardRequest.current = undefined;
        setClipboardBusy(false);
      }
    }
  }
  function batchAction(kind: 'download' | 'move' | 'delete', entry?: Entry) {
    if (demoDirectories) return;
    if (readOnly && kind !== 'download') {
      setError(uiMessage('files:remoteWritesAreDisabledInFileBrowsingMode'));
      return;
    }
    const paths =
      entry && !selectedEntries.some((e) => e.path === entry.path)
        ? [entry.path]
        : selectedEntries.map((e) => e.path);
    setError('');
    setOverwrite(false);
    setBatch({ kind, paths });
  }
  async function performBatch(target: string) {
    if (!batch || working || demoDirectories) return;
    setWorking(true);
    setError('');
    setDeleteProgress('');
    try {
      if (batch.kind === 'download') {
        const result = await StartDownloads(id, batch.paths, overwrite);
        setResults([
          ...(result.items || []).map((t) => ({
            path: t.name,
            target: '',
            state: 'queued',
            error: '',
          })),
          ...(result.errors || []).map((error) => ({
            path: '',
            target: '',
            state: 'not_run',
            error,
          })),
        ]);
      } else {
        const request =
          batch.kind === 'move'
            ? MoveRemotePaths(id, batch.paths, target)
            : DeleteRemotePaths(id, batch.paths);
        if (batch.kind === 'delete') deletion.current = request;
        const result = (await request) || [];
        setResults(result);
        const parents = new Set(
          batch.paths.map((path) => path.slice(0, path.lastIndexOf('/')) || '/'),
        );
        if (batch.kind === 'move') parents.add(target);
        for (const parent of parents) await refreshDirectory(parent);
        const removed = result.find(
          (item) => item.state === 'done' && inDirectory(directory, item.path),
        );
        if (removed) await load(removed.path.slice(0, removed.path.lastIndexOf('/')) || '/');
      }
      setBatch(undefined);
    } catch (e) {
      setError(e);
      if (batch.kind === 'delete')
        await refreshDirectory(directory).catch((refreshError) => setError([e, refreshError]));
    } finally {
      deletion.current = undefined;
      setWorking(false);
    }
  }
  async function perform(name = '') {
    if (readOnly) {
      setError(uiMessage('files:remoteWritesAreDisabledInFileBrowsingMode'));
      return;
    }
    if (!action || working || demoDirectories) return;
    setWorking(true);
    setError('');
    try {
      const created = `${action.path.replace(/\/$/, '')}/${name}`;
      if (action.kind === 'mkdir') await CreateRemoteDirectory(id, created);
      if (action.kind === 'create') await CreateRemoteFile(id, created);
      if (action.kind === 'rename')
        await RenameRemotePath(
          id,
          action.path,
          `${action.path.slice(0, action.path.lastIndexOf('/') + 1)}${name}`,
        );
      if (action.kind === 'delete') await DeleteRemotePath(id, action.path);
      setAction(undefined);
      const parent =
        action.kind === 'mkdir' || action.kind === 'create'
          ? action.path
          : action.path.slice(0, action.path.lastIndexOf('/')) || '/';
      await refreshDirectory(parent);
      if (action.kind === 'mkdir' || action.kind === 'create') {
        const listing = await tree.read(parent);
        const entry = (listing.entries || []).find((entry) => entry.path === created);
        if (entry) {
          pick(entry.path);
          setSelection([entry.path]);
          if (action.kind === 'mkdir' && !listView) {
            setDirectory(entry.path);
            onDirectory?.(entry.path);
          }
          if (action.kind === 'create') await onOpen(entry);
        }
      }
    } catch (e) {
      setError(e);
    } finally {
      setWorking(false);
    }
  }
  return {
    batch,
    setBatch,
    results,
    setResults,
    action,
    setAction,
    working,
    deletion,
    deleteProgress,
    clipboardBusy,
    pastePreview,
    setPastePreview,
    clipboardCopied,
    overwrite,
    setOverwrite,
    regular,
    copyable,
    fileClipboard,
    batchAction,
    performBatch,
    perform,
  };
}
