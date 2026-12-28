import { useMessageState } from '../../i18n/useMessageState.ts';
import { useTranslation } from 'react-i18next';
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import type { Entry } from '../../../bindings/github.com/Sanjeever/termquay/internal/files/models';
import useDirectoryNavigation from './useDirectoryNavigation';
import useFileOperations from './useFileOperations';

export type FileBrowserProps = {
  id: string;
  connectionID: string;
  visible: boolean;
  readOnly?: boolean;
  onToggleReadOnly?(): void;
  changingMode?: boolean;
  onOpen(entry: Entry, view?: 'text' | 'image'): Promise<void>;
  previewOnClick?: boolean;
  onTogglePreview?(): void;
  onPreview?(entry: Entry): Promise<void>;
  onOpenFile?(path: string, line: number): Promise<void>;
  onClose(): void;
  initialDirectory?: string;
  defaultListView?: boolean;
  onDirectory?(path: string): void;
  directoryRequest?: { path: string; sequence: number; locate?: boolean };
  followDirectory?: boolean;
  onFollowDirectory?(): void;
  onBrowseDirectory?(): void;
  directoryFollowStatus?: 'waiting' | 'inserted' | 'ready' | 'inactive';
  onEnableDirectoryReporting?(): void;
  onTerminalDirectory?(path: string): void;
  demoDirectories?: Record<string, Entry[]>;
  pathInputRef?: Ref<HTMLInputElement>;
  quickFiles?: Ref<() => string[]>;
};
export default function useFileBrowser({
  id,
  connectionID,
  visible,
  readOnly = false,
  onToggleReadOnly,
  changingMode = false,
  onOpen,
  previewOnClick,
  onTogglePreview,
  onPreview,
  onOpenFile,
  onClose,
  initialDirectory = '',
  defaultListView = false,
  onDirectory,
  directoryRequest,
  followDirectory,
  onFollowDirectory,
  onBrowseDirectory,
  directoryFollowStatus,
  onEnableDirectoryReporting,
  onTerminalDirectory,
  demoDirectories,
  pathInputRef,
  quickFiles,
}: FileBrowserProps) {
  useTranslation();
  const [menu, setMenu] = useState('');
  const [error, setError] = useMessageState('');
  const [folderUploadOpen, setFolderUploadOpen] = useState(false);
  const [logPath, setLogPath] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const filterButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!visible) setSearchOpen(false);
  }, [visible]);
  const {
    directory,
    setDirectory,
    listView,
    setListView,
    tree,
    selected,
    selection,
    setSelection,
    anchor,
    loading,
    pathDraft,
    setPathDraft,
    history,
    bookmarks,
    filter,
    setFilter,
    filterOpen,
    setFilterOpen,
    sort,
    setSort,
    descending,
    setDescending,
    showHidden,
    setShowHidden,
    bookmarkSaving,
    list,
    panel,
    load,
    browse,
    refreshDirectory,
    rows,
    visibleEntries,
    focusedVisible,
    root,
    directoryFailure,
    focusEntry,
    toggle,
    selectedEntries,
    pick,
    toggleBookmark,
  } = useDirectoryNavigation({
    id,
    connectionID,
    visible,
    initialDirectory,
    defaultListView,
    onDirectory,
    directoryRequest,
    onBrowseDirectory,
    demoDirectories,
    setError,
  });
  const {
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
  } = useFileOperations({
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
  });
  useImperativeHandle(
    quickFiles,
    () => () => visibleEntries.filter(regular).map((entry) => entry.path),
  );
  async function open(entry: Entry, view?: 'text' | 'image') {
    if (entry.directory) await browse(entry.path);
    else {
      try {
        setError('');
        await onOpen(entry, view);
      } catch (e) {
        setError(e);
      }
    }
  }
  function keyDown(e: React.KeyboardEvent, entry: Entry, index: number) {
    if (
      e.nativeEvent.isComposing ||
      e.defaultPrevented ||
      (e.target as HTMLElement).closest('input,textarea,select,[role=menu]')
    )
      return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      setSelection(visibleEntries.map((e) => e.path));
    }
    if (e.key === ' ') {
      e.preventDefault();
      pick(entry.path, true, e.shiftKey);
    }
    if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
      e.preventDefault();
      if (!selection.includes(entry.path)) pick(entry.path);
      setMenu(entry.path);
    }
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
      e.preventDefault();
      const next =
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? rows.length - 1
            : Math.max(0, Math.min(rows.length - 1, index + (e.key === 'ArrowDown' ? 1 : -1)));
      pick(rows[next].entry.path, false, e.shiftKey);
      focusEntry(rows[next].entry.path);
    }
    if (!listView && e.key === 'ArrowRight' && entry.directory) {
      e.preventDefault();
      if (!tree.expanded.has(entry.path)) toggle(entry.path);
      else if (rows[index + 1]?.parent === entry.path) {
        pick(rows[index + 1].entry.path);
        focusEntry(rows[index + 1].entry.path);
      }
    }
    if (!listView && e.key === 'ArrowLeft') {
      e.preventDefault();
      if (entry.directory && tree.expanded.has(entry.path)) toggle(entry.path);
      else if (rows[index].parent !== '/') {
        pick(rows[index].parent);
        focusEntry(rows[index].parent);
      }
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!entry.directory && !selection.includes(entry.path)) pick(entry.path);
      void open(entry);
    }
    if (e.key === 'F2' && selectedEntries.length <= 1 && !demoDirectories && !readOnly) {
      e.preventDefault();
      setError('');
      setAction({ kind: 'rename', path: entry.path });
    }
    if (e.key === 'Delete') {
      e.preventDefault();
      batchAction('delete', entry);
    }
  }

  return {
    panel,
    readOnly,
    demoDirectories,
    visible,
    id,
    directory,
    refreshDirectory,
    fileClipboard,
    batch,
    action,
    error,
    setError,
    directoryFailure,
    load,
    filterButton,
    focusEntry,
    filterOpen,
    filter,
    setFilter,
    setFilterOpen,
    onOpenFile,
    setSearchOpen,
    loading,
    listView,
    sort,
    descending,
    setDescending,
    setSort,
    root,
    visibleEntries,
    filePanelHeader: {
      id,
      readOnly,
      onToggleReadOnly,
      changingMode,
      previewOnClick,
      onTogglePreview,
      onClose,
      followDirectory,
      onFollowDirectory,
      directoryFollowStatus,
      onEnableDirectoryReporting,
      onTerminalDirectory,
      demoDirectories,
      directory,
      menu,
      setMenu,
      setError,
      setAction,
      working,
      filterButton,
      filterOpen,
      toggleFilter() {
        if (filterOpen) setFilter('');
        setFilterOpen(!filterOpen);
      },
      sort,
      setSort,
      descending,
      setDescending,
      showHidden,
      setShowHidden,
      setFolderUploadOpen,
      refreshDirectory,
      fileClipboard,
    },
    directoryToolbar: {
      readOnly,
      demoDirectories,
      pathInputRef,
      directory,
      listView,
      setListView,
      selected,
      setSelection,
      anchor,
      loading,
      pathDraft,
      setPathDraft,
      working,
      clipboardBusy,
      clipboardCopied,
      history,
      bookmarks,
      bookmarkSaving,
      load,
      browse,
      refreshDirectory,
      visibleEntries,
      focusedVisible,
      focusEntry,
      fileClipboard,
      toggleBookmark,
    },
    fileList: {
      id,
      visible,
      readOnly,
      previewOnClick,
      onPreview,
      demoDirectories,
      listView,
      tree,
      selected,
      selection,
      menu,
      setMenu,
      batch,
      setError,
      action,
      setAction,
      working,
      clipboardBusy,
      setLogPath,
      list,
      refreshDirectory,
      rows,
      focusedVisible,
      toggle,
      selectedEntries,
      pick,
      regular,
      copyable,
      fileClipboard,
      batchAction,
      open,
      perform,
      keyDown,
    },
    fileSelection: {
      readOnly,
      demoDirectories,
      setSelection,
      results,
      setResults,
      working,
      clipboardBusy,
      visibleEntries,
      selectedEntries,
      regular,
      copyable,
      fileClipboard,
      batchAction,
    },
    fileOperationDialogs: {
      id,
      visible,
      onOpenFile,
      directory,
      batch,
      setBatch,
      error,
      setError,
      action,
      setAction,
      working,
      deletion,
      deleteProgress,
      pastePreview,
      setPastePreview,
      overwrite,
      setOverwrite,
      folderUploadOpen,
      setFolderUploadOpen,
      logPath,
      setLogPath,
      searchOpen,
      setSearchOpen,
      browse,
      performBatch,
      perform,
    },
  };
}
export type FileBrowserViews = ReturnType<typeof useFileBrowser>;
