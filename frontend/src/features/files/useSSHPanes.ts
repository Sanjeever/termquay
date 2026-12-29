import type useSSHWorkspace from './useSSHWorkspace';
import type useSSHDocks from './useSSHDocks';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SSHLayout } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import { type PaneColumns } from './WorkspacePanes';
import { isImagePath } from './fileTypes';
import { isDirty } from './fileDrafts';

function focusPaneContent(center: HTMLElement | null, path: string) {
  if (!path || document.querySelector('[role=dialog][data-open=true]')) return false;
  const selector = `[data-tab-id="${CSS.escape(path)}"]`;
  const target = Array.from(
    center?.querySelectorAll<HTMLElement>(
      `${selector} :is(.terminal-search > input, .xterm-helper-textarea, .cm-content, [data-image-preview], [data-markdown-preview])`,
    ) || [],
  ).find((element) => element.getClientRects().length > 0);
  target?.focus({ preventScroll: true });
  return !!target;
}

export default function useSSHPanes(
  workspace: ReturnType<typeof useSSHWorkspace>,
  docks: ReturnType<typeof useSSHDocks>,
) {
  const {
    sessionID,
    state,
    initialLayout,
    visible,
    drafts,
    selection,
    setSelection,
    activePane,
    setActivePane,
    paneAssignments,
    setPaneAssignments,
    split,
    setSplit,
    splitDirection,
    setSplitDirection,
    splitColumns,
    setSplitColumns,
    columnRatio,
    maximized,
    setMaximized,
    ratio,
    terminals,
    tmuxBindings,
    fileOrder,
    setFileOrder,
    tabHistory,
    setPinned,
    previewPath,
    setPreviewPath,
    fileViews,
    restoring,
    creating,
    restoreReady,
    terminalOwners,
    directory,
    followDirectory,
    setDirectoryRequest,
    terminalDirectories,
    directorySetups,
    setDirectorySetups,
    terminalHandles,
    monitorToggle,
    filesToggle,
    aiToggle,
    changeCallback,
  } = workspace;
  const {
    filesOpen,
    filesWidth,
    monitorOpen,
    focus,
    narrow,
    setNarrowPanel,
    currentDirty,
    panels,
    panelReturnFocus,
    filePathInput,
    focusFilePathOnOpen,
    previousToolView,
    toolView,
    filesShown,
    leftShown,
  } = docks;
  useEffect(() => {
    changeCallback.current();
  }, [
    changeCallback,
    drafts,
    terminals,
    tmuxBindings,
    fileOrder,
    paneAssignments,
    selection,
    activePane,
    split,
    splitDirection,
    splitColumns,
    columnRatio,
    maximized,
    ratio,
    directory,
    filesOpen,
    filesWidth,
    monitorOpen,
    focus,
    restoreReady,
    restoring,
  ]);
  const dirty = drafts.some((d) => isDirty(d));
  useEffect(() => {
    if (!previewPath) return;
    const draft = drafts.find((d) => d.path === previewPath);
    if (draft && (isDirty(draft) || draft.saving || draft.sudo)) setPreviewPath('');
  }, [drafts, previewPath, setPreviewPath]);
  currentDirty.current = dirty;
  const tabIDs = [...terminals, ...fileOrder];
  const paneCount = splitColumns === 'grid' ? 4 : splitColumns === 'bottom' ? 3 : split ? 2 : 1;
  const paneFor = (path: string) => (split ? paneAssignments[path] || 0 : 0);
  const paneSelected = selection.map((path, pane) =>
    tabIDs.includes(path) && paneFor(path) === pane
      ? path
      : tabIDs.find((t) => paneFor(t) === pane) || '',
  );
  useEffect(() => {
    const live = new Set(terminals);
    setPinned((previous) => {
      const next = previous.filter((id) => live.has(id) || fileOrder.includes(id));
      return next.length === previous.length ? previous : next;
    });
    for (const id of tabHistory.current) {
      if (!live.has(id) && !fileOrder.includes(id)) tabHistory.current.delete(id);
    }
    for (const key of terminalOwners.current.keys())
      if (!live.has(key)) terminalOwners.current.delete(key);
    for (const key of terminalDirectories.current.keys())
      if (!live.has(key)) terminalDirectories.current.delete(key);
    setDirectorySetups((previous) =>
      Object.fromEntries(Object.entries(previous).filter(([key]) => live.has(key))),
    );
    if (!restoring)
      setPaneAssignments((previous) => {
        const ids = Object.keys(previous);
        const next = ids.filter((path) => live.has(path) || fileOrder.includes(path));
        return next.length === ids.length
          ? previous
          : Object.fromEntries(next.map((path) => [path, previous[path]]));
      });
  }, [
    terminals,
    fileOrder,
    restoring,
    setPinned,
    tabHistory,
    terminalOwners,
    terminalDirectories,
    setDirectorySetups,
    setPaneAssignments,
  ]);
  const active = paneSelected[activePane] || '';
  const center = useRef<HTMLDivElement>(null);
  const [dragged, setDragged] = useState('');
  useEffect(() => {
    if (!visible || (!terminals.includes(dragged) && !fileOrder.includes(dragged))) setDragged('');
  }, [visible, dragged, terminals, fileOrder]);
  const hadSidebar = useRef(false);
  function focusTab(path = active) {
    return focusPaneContent(center.current, path);
  }
  useLayoutEffect(() => {
    if (center.current) center.current.inert = !!toolView;
    const closed = hadSidebar.current && !leftShown;
    hadSidebar.current = visible && leftShown;
    if (!visible) {
      previousToolView.current = null;
      return;
    }
    const previous = previousToolView.current;
    previousToolView.current = toolView;
    if (toolView) {
      const panel = panels.current?.querySelector<HTMLElement>(
        `[data-workspace-panel="${toolView}"]`,
      );
      if (previous !== toolView && !panel?.contains(document.activeElement)) {
        panel?.focus({ preventScroll: true });
      }
    } else if (previous) {
      const target = panelReturnFocus.current;
      panelReturnFocus.current = undefined;
      const focused = document.activeElement;
      if (
        focused === document.body ||
        focused?.closest(
          '.ssh-toolbar, .activity-bar, [data-workspace-panel][hidden], [data-workspace-return]',
        )
      ) {
        if (target?.isConnected && target.getClientRects().length) {
          target.focus({ preventScroll: true });
        } else if (!focusPaneContent(center.current, active)) {
          const toggle = { files: filesToggle, monitor: monitorToggle, ai: aiToggle }[previous];
          toggle.current?.focus({ preventScroll: true });
        }
      }
    } else if (closed && document.activeElement?.closest('.activity-bar, .workbench-tools')) {
      focusPaneContent(center.current, active);
    }
  }, [
    active,
    leftShown,
    toolView,
    visible,
    previousToolView,
    panels,
    panelReturnFocus,
    filesToggle,
    monitorToggle,
    aiToggle,
  ]);
  useLayoutEffect(() => {
    if (visible && filesShown && focusFilePathOnOpen.current) {
      focusFilePathOnOpen.current = false;
      filePathInput.current?.focus({ preventScroll: true });
    }
  }, [filesShown, visible, focusFilePathOnOpen, filePathInput]);
  useLayoutEffect(() => {
    if (!active) return;
    tabHistory.current.delete(active);
    tabHistory.current.add(active);
  }, [active, tabHistory]);
  const activeTerminal =
    state === 'connected' &&
    terminals.includes(active) &&
    terminalOwners.current.get(active) === sessionID &&
    !terminalHandles.current.get(active)?.ended();
  const directoryFollowStatus = !activeTerminal
    ? ('inactive' as const)
    : directorySetups[active] || 'waiting';
  useEffect(() => {
    const path = terminalDirectories.current.get(active);
    if (
      followDirectory &&
      path &&
      state === 'connected' &&
      terminalOwners.current.get(active) === sessionID
    )
      setDirectoryRequest((previous) => ({ path, sequence: (previous?.sequence || 0) + 1 }));
  }, [
    active,
    followDirectory,
    sessionID,
    state,
    setDirectoryRequest,
    terminalDirectories,
    terminalOwners,
  ]);
  const firstPopulatedPane = paneSelected.findIndex(Boolean);
  useEffect(() => {
    if (!active && firstPopulatedPane >= 0) setActivePane(firstPopulatedPane);
  }, [active, firstPopulatedPane, setActivePane]);
  function selectInPane(pane: number, path: string) {
    setSelection((previous) => previous.map((value, index) => (index === pane ? path : value)));
    setActivePane(pane);
  }
  function assignToPane(path: string, pane: number) {
    setPaneAssignments((previous) => ({ ...previous, [path]: pane }));
  }
  function setActive(path: string) {
    selectInPane(paneFor(path), path);
  }
  function revealFile(path: string) {
    if (fileOrder.includes(path)) setActive(path);
    else {
      const paired =
        split &&
        splitDirection === 'columns' &&
        terminals.length > 0 &&
        terminals.every((id) => paneFor(id) === 1) &&
        fileOrder.length > 0 &&
        fileOrder.every((id) => paneFor(id) === 0);
      const pane = !paired && split && splitDirection === 'columns' ? activePane : 0;
      if (pane > 0) assignToPane(path, pane);
      setFileOrder((previous) => (previous.includes(path) ? previous : [...previous, path]));
      selectInPane(pane, path);
    }
    if (narrow) setNarrowPanel(null);
  }
  function shown(path: string) {
    return path === paneSelected[paneFor(path)] && (!maximized || paneFor(path) === activePane);
  }
  function panePosition(pane: number, tabs = false) {
    if (splitColumns && !maximized) {
      const bottom = splitColumns === 'bottom' ? pane > 0 : pane > 1;
      const right = splitColumns === 'bottom' ? pane === 2 : pane % 2 === 1;
      return {
        gridColumn: splitColumns === 'bottom' && !bottom ? '1 / -1' : right ? 3 : 1,
        gridRow: (bottom ? 4 : 1) + (tabs ? 0 : 1),
      };
    }
    const stacked = split && !maximized && splitDirection === 'rows';
    return {
      gridColumn: maximized || pane === 0 || stacked ? 1 : 3,
      gridRow: stacked && pane === 1 ? (tabs ? 4 : 5) : tabs ? 1 : 2,
    };
  }
  function imageFile(path: string) {
    return fileViews[path] ? fileViews[path] === 'image' : isImagePath(path);
  }
  function moveActive() {
    if (!active) return;
    const target = (paneFor(active) + 1) % Math.max(2, paneCount);
    setSplit(true);
    setMaximized(false);
    assignToPane(active, target);
    selectInPane(target, active);
    requestAnimationFrame(() => focusTab(active));
  }
  function dropTab(destination: number, direction?: 'rows' | 'columns') {
    setDragged('');
    if (!dragged || !tabIDs.includes(dragged) || restoring || creating) return;
    if (direction) {
      const other = 1 - destination;
      const neighbor = active !== dragged ? active : tabIDs.find((tab) => tab !== dragged);
      if (!neighbor) return;
      setPaneAssignments(
        Object.fromEntries(tabIDs.map((tab) => [tab, tab === dragged ? destination : other])),
      );
      const next = ['', '', '', ''];
      next[destination] = dragged;
      next[other] = neighbor;
      setSelection(next);
      setSplit(true);
      setSplitColumns(undefined);
      setSplitDirection(direction);
      setActivePane(destination);
    } else {
      const from = paneFor(dragged);
      if (
        from !== destination &&
        paneCount === 2 &&
        !tabIDs.some((id) => id !== dragged && paneFor(id) === from)
      ) {
        mergePanes(dragged);
        return;
      }
      assignToPane(dragged, destination);
      selectInPane(destination, dragged);
    }
    if (previewPath === dragged) setPreviewPath('');
    setMaximized(false);
    requestAnimationFrame(() => focusTab(dragged));
  }
  function applyColumns(mode: PaneColumns) {
    if (splitColumns === mode) return;
    const ordered = [...new Set([...paneSelected.filter(Boolean), ...tabIDs])];
    const nextPanes: Record<string, number> = {};
    const nextSelection = ['', '', '', ''];
    let terminalCount = 0;
    ordered.forEach((path, index) => {
      const pane =
        mode === 'grid'
          ? Math.min(3, index)
          : terminals.includes(path)
            ? Math.min(2, ++terminalCount)
            : 0;
      nextPanes[path] = pane;
      if (!nextSelection[pane] || path === active) nextSelection[pane] = path;
    });
    setPaneAssignments(nextPanes);
    setSelection(nextSelection);
    setActivePane(nextPanes[active] || 0);
    setSplit(true);
    setSplitDirection('rows');
    setSplitColumns(mode);
    setMaximized(false);
  }
  function applyTwoPanes(direction: 'rows' | 'columns') {
    if (!split) {
      setPaneAssignments(Object.fromEntries(terminals.map((id) => [id, 1])));
      setSelection([fileOrder[0] || '', terminals[0] || '', '', '']);
      setActivePane(fileOrder.length ? 0 : 1);
    } else if (splitColumns) {
      setPaneAssignments(
        Object.fromEntries(tabIDs.map((path) => [path, Math.min(1, paneFor(path))])),
      );
      setSelection([paneSelected[0], activePane > 0 ? active : paneSelected[1], '', '']);
      setActivePane(Math.min(1, activePane));
    }
    setSplit(true);
    setSplitDirection(direction);
    setSplitColumns(undefined);
    setMaximized(false);
  }
  function mergePanes(path = active || paneSelected.find(Boolean) || '') {
    setSplit(false);
    setSplitColumns(undefined);
    setPaneAssignments({});
    setSelection([path, '', '', '']);
    setActivePane(0);
    setMaximized(false);
    requestAnimationFrame(() => focusTab(path));
  }
  function pairFileAndTerminal(direction: 'columns' | 'rows' = 'columns') {
    if (restoring || creating) return;
    const recent = [...tabHistory.current].reverse();
    const file = recent.find((path) => fileOrder.includes(path)) ?? fileOrder[0];
    const terminal = recent.find((id) => terminals.includes(id)) ?? terminals[0];
    if (!file || !terminal) return;
    setNarrowPanel(null);
    setPaneAssignments(Object.fromEntries(terminals.map((path) => [path, 1])));
    setSelection([file, terminal, '', '']);
    setActivePane(direction === 'rows' || active === terminal ? 1 : 0);
    setSplit(true);
    setSplitDirection(direction);
    setSplitColumns(undefined);
    setMaximized(false);
    requestAnimationFrame(() =>
      focusTab(direction === 'rows' || active === terminal ? terminal : file),
    );
  }
  function layout(): SSHLayout {
    if (restoring && initialLayout) return initialLayout;
    const live = terminals
      .filter(
        (t) =>
          tmuxBindings[t] ||
          (terminalOwners.current.get(t) === sessionID && !terminalHandles.current.get(t)?.ended()),
      )
      .slice(-8);
    const ordered = [...live, ...fileOrder];
    return {
      tabs: ordered.map((path) => ({
        kind: live.includes(path) ? 'terminal' : 'file',
        path: live.includes(path) ? '' : path,
        pane: paneFor(path),
        ...(live.includes(path) && tmuxBindings[path] ? { tmux_session: tmuxBindings[path] } : {}),
      })),
      selected: [ordered.indexOf(paneSelected[0]), ordered.indexOf(paneSelected[1])],
      active_pane: activePane,
      split,
      split_direction: splitDirection,
      ...(splitColumns
        ? {
            split_columns: {
              mode: splitColumns,
              ratio: columnRatio,
              selected: paneSelected.slice(2, paneCount).map((path) => ordered.indexOf(path)),
            },
          }
        : {}),
      maximized,
      ratio,
      directory,
      files_open: filesOpen,
      files_width: Math.round(filesWidth),
      monitor_open: monitorOpen,
      focus,
    };
  }

  return {
    active,
    revealFile,
    dirty,
    tabIDs,
    paneCount,
    paneFor,
    paneSelected,
    center,
    focusTab,
    activeTerminal,
    directoryFollowStatus,
    setActive,
    selectInPane,
    assignToPane,
    shown,
    panePosition,
    imageFile,
    moveActive,
    dragged,
    setDragged,
    dropTab,
    applyColumns,
    applyTwoPanes,
    pairFileAndTerminal,
    mergePanes,
    layout,
  };
}
