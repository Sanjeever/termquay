import { t as translate } from '../../i18n/index.ts';
import { message as uiMessage } from '../../i18n/messages.ts';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  GetDirectoryBookmarks,
  SetDirectoryBookmarks,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type { Entry } from '../../../bindings/github.com/Sanjeever/termquay/internal/files/models';
import { selectItems } from '../../lib/selection';
import useFileTree from './useFileTree';
import { fileTreeRows, inDirectory } from './fileTree';
import type { Dispatch } from 'react';

export default function useDirectoryNavigation({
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
}: {
  id: string;
  connectionID: string;
  visible: boolean;
  initialDirectory: string;
  defaultListView: boolean;
  onDirectory: ((path: string) => void) | undefined;
  directoryRequest: { path: string; sequence: number; locate?: boolean } | undefined;
  onBrowseDirectory: (() => void) | undefined;
  demoDirectories: Record<string, Entry[]> | undefined;
  setError: Dispatch<unknown>;
}) {
  const [directory, setDirectory] = useState(initialDirectory);
  const [listView, setListView] = useState(defaultListView);
  const tree = useFileTree(id, visible, demoDirectories);
  const [selected, setSelected] = useState('');
  const [selection, setSelection] = useState<string[]>([]);
  const anchor = useRef('');
  const [navigationFailure, setNavigationFailure] = useState<{ path: string; message: unknown }>();
  const [loading, setLoading] = useState(false);
  const [pathDraft, setPathDraft] = useState<string>();
  const [revealed, setRevealed] = useState<{ path: string; tree: boolean }>();
  const [history, setHistory] = useState<{ paths: string[]; index: number }>({
    paths: [],
    index: -1,
  });
  const [bookmarks, setBookmarks] = useState<string[]>([]);
  const [filter, setFilter] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [sort, setSort] = useState('name');
  const [descending, setDescending] = useState(false);
  const [showHidden, setShowHidden] = useState(true);
  const [bookmarkSaving, setBookmarkSaving] = useState(false);
  const loaded = useRef(false);
  const pending = useRef<ReturnType<typeof tree.reveal>>();
  const list = useRef<HTMLUListElement>(null);
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const element = list.current;
    if (!element?.getClientRects().length || !revealed) return;
    if (revealed.tree) {
      element
        .querySelector<HTMLElement>(`[data-tree-path="${CSS.escape(revealed.path)}"]`)
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else {
      element.scrollTop = 0;
    }
  }, [revealed]);
  useEffect(() => {
    const element = panel.current;
    if (!element || demoDirectories) return;
    const observer = new MutationObserver(() => {
      const target = element.matches('.file-drop-target-active')
        ? element
        : element.querySelector<HTMLElement>('.file-drop-target-active');
      element.querySelector('[data-upload-target]')?.removeAttribute('data-upload-target');
      if (target) {
        const directory = target.dataset.remoteDirectory || '';
        element.dataset.dropDirectory = directory;
        element.dataset.dropLabel = translate('files:dropUploadTarget', { path: directory });
        const row = element.querySelector<HTMLElement>(
          `[data-tree-path="${CSS.escape(directory)}"]`,
        );
        if (row) {
          row.dataset.uploadTarget = 'true';
          element.dataset.dropRow = 'true';
        } else delete element.dataset.dropRow;
      } else {
        delete element.dataset.dropDirectory;
        delete element.dataset.dropLabel;
        delete element.dataset.dropRow;
      }
    });
    observer.observe(element, { subtree: true, attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, [demoDirectories]);
  const lastDirectoryRequest = useRef(0);
  /* oxlint-disable react/exhaustive-deps -- Only a new explicit directory request navigates; render-created tree methods must not replay navigation. */
  useEffect(() => {
    if (visible && directoryRequest && lastDirectoryRequest.current !== directoryRequest.sequence) {
      lastDirectoryRequest.current = directoryRequest.sequence;
      if (directoryRequest.locate) {
        setFilter('');
        setShowHidden(true);
      }
      void load(directoryRequest.path);
    }
  }, [visible, directoryRequest]);
  /* oxlint-enable react/exhaustive-deps */

  async function load(path: string, historyIndex?: number, showTree = !listView) {
    setNavigationFailure(undefined);
    setLoading(true);
    const request = (async () => {
      return tree.reveal(path, false, showTree);
    })();
    pending.current = request;
    try {
      const result = await request;
      if (pending.current !== request) return;
      setDirectory(result.path);
      onDirectory?.(result.path);
      setSelected(result.path);
      setSelection([]);
      anchor.current = '';
      setRevealed({ path: result.path, tree: showTree });
      loaded.current = true;
      setHistory((prev) => {
        if (historyIndex !== undefined) return { ...prev, index: historyIndex };
        if (prev.paths[prev.index] === result.path) return prev;
        const paths = [...prev.paths.slice(0, prev.index + 1), result.path].slice(-100);
        return { paths, index: paths.length - 1 };
      });
    } catch (e) {
      if (pending.current === request) setNavigationFailure({ path, message: e });
    } finally {
      if (pending.current === request) {
        pending.current = undefined;
        setLoading(false);
      }
    }
  }
  function browse(path: string, historyIndex?: number) {
    onBrowseDirectory?.();
    return load(path, historyIndex);
  }
  async function refreshDirectory(path = directory) {
    setLoading(true);
    try {
      const available = await tree.refresh(path);
      setSelection((previous) => previous.filter((value) => available.has(value)));
    } catch (error) {
      setError(error);
    } finally {
      setLoading(false);
    }
  }
  /* oxlint-disable react/exhaustive-deps -- Workspace identity resets navigation; directory and visibility changes have their own paths. */
  useEffect(() => {
    loaded.current = false;
    if (visible) void load(directory);
    return () => {
      pending.current = undefined;
    };
  }, [id]);
  /* oxlint-enable react/exhaustive-deps */
  /* oxlint-disable react/exhaustive-deps -- Visibility resumes an unloaded directory; successful navigation must not trigger another load. */
  useEffect(() => {
    if (visible && !loaded.current && !pending.current) void load(directory);
    if (!visible && pending.current) {
      pending.current = undefined;
      loaded.current = false;
      setLoading(false);
    }
  }, [visible]);
  /* oxlint-enable react/exhaustive-deps */
  useEffect(() => {
    if (!connectionID || demoDirectories) return;
    let ended = false;
    GetDirectoryBookmarks(connectionID)
      .then((values) => {
        if (!ended) setBookmarks(values || []);
      })
      .catch((e) => {
        if (!ended) setError(e);
      });
    return () => {
      ended = true;
    };
  }, [connectionID, demoDirectories, setError]);
  const rows = fileTreeRows(tree.nodes, tree.expanded, {
    filter,
    showHidden,
    sort,
    descending,
    directory: listView ? directory || '/' : undefined,
  });
  const visibleEntries = rows.map((row) => row.entry);
  const focusedVisible = visibleEntries.some((entry) => entry.path === selected);
  const listingPath = listView ? directory || '/' : '/';
  const root = tree.nodes[listingPath];
  const directoryFailure =
    navigationFailure || (root?.error ? { path: listingPath, message: root.error } : undefined);
  function focusEntry(path: string) {
    setSelected(path);
    requestAnimationFrame(() =>
      list.current?.querySelector<HTMLElement>(`[data-tree-path="${CSS.escape(path)}"]`)?.focus(),
    );
  }
  function toggle(path: string) {
    setError('');
    if (tree.expanded.has(path)) {
      tree.collapse(path);
      setSelection((prev) => prev.filter((value) => value === path || !inDirectory(value, path)));
      if (selected !== path && inDirectory(selected, path)) focusEntry(path);
    } else
      void tree.expand(path).catch((e) => {
        if (e instanceof RangeError) setError(e);
      });
  }
  const selectedEntries = visibleEntries.filter((entry) => selection.includes(entry.path));
  function pick(path: string, toggle = false, range = false) {
    setSelected(path);
    setSelection((prev) =>
      selectItems(
        visibleEntries.map((e) => e.path),
        prev,
        path,
        anchor.current,
        toggle,
        range,
      ),
    );
    if (!range) anchor.current = path;
    if (!listView && !toggle && !range) {
      const entry = visibleEntries.find((entry) => entry.path === path);
      const target = entry?.directory ? path : path.slice(0, path.lastIndexOf('/')) || '/';
      if (directory !== target) onBrowseDirectory?.();
      setDirectory(target);
      onDirectory?.(target);
    }
  }
  async function toggleBookmark() {
    if (!directory || bookmarkSaving) return;
    const next = bookmarks.includes(directory)
      ? bookmarks.filter((p) => p !== directory)
      : [...bookmarks, directory];
    if (next.length > 32) {
      setError(uiMessage('files:directoryBookmarkLimitReached32'));
      return;
    }
    setBookmarkSaving(true);
    try {
      if (connectionID && !demoDirectories) await SetDirectoryBookmarks(connectionID, next);
      setBookmarks(next);
    } catch (e) {
      setError(e);
    } finally {
      setBookmarkSaving(false);
    }
  }

  return {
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
  };
}
