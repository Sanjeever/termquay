import type useSSHWorkspace from './useSSHWorkspace';
import type useSSHDocks from './useSSHDocks';
import type useSSHPanes from './useSSHPanes';

import { message as uiMessage } from '../../i18n/messages.ts';
import {
  CreateTerminal,
  CreateShellTerminal,
  CloseTerminal,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import { type PaneColumns } from './WorkspacePanes';
import { CreateTmuxTerminal } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import { isDirty } from './fileDrafts';

export default function useSSHTabs(
  workspace: ReturnType<typeof useSSHWorkspace>,
  docks: ReturnType<typeof useSSHDocks>,
  panes: ReturnType<typeof useSSHPanes>,
) {
  const {
    sessionID,
    state,
    setError,
    disposed,
    instance,
    drafts,
    draftsRef,
    updateDrafts,
    reads,
    clearDownloadError,
    activePane,
    setActivePane,
    split,
    setSplit,
    splitDirection,
    setSplitDirection,
    splitColumns,
    setSplitColumns,
    setMaximized,
    terminals,
    setTerminals,
    tmuxBindings,
    setTmuxBindings,
    tmuxAttached,
    tmuxRequest,
    setFileOrder,
    tabHistory,
    previewPath,
    setPreviewPath,
    setFileViews,
    setMarkdownAnchor,
    restoring,
    setPendingErrors,
    terminalOwners,
    setFileJump,
    closing,
    setClosing,
    creating,
    setCreating,
  } = workspace;
  const { setNarrowPanel, toolView } = docks;
  const { tabIDs, paneFor, paneSelected, active, focusTab, selectInPane, assignToPane, setActive } =
    panes;
  async function newTerminal(
    pane = split && splitDirection === 'rows' && !splitColumns ? 1 : activePane,
    direction?: 'rows' | 'columns',
    columns?: PaneColumns,
    shell?: string,
  ) {
    if (state !== 'connected' || creating || restoring || terminals.length >= 16) return;
    setCreating(true);
    try {
      const result = await (shell === undefined
        ? CreateTerminal(sessionID)
        : CreateShellTerminal(sessionID, shell));
      if (disposed.current || instance.current !== sessionID) {
        CloseTerminal(result.id);
        return;
      }
      terminalOwners.current.set(result.id, sessionID);
      if (shell !== undefined)
        workspace.terminalShells.current.set(
          result.id,
          shell || workspace.remote?.default_shell || '',
        );
      setTerminals((prev) => [...prev, result.id]);
      if (pane > 0) {
        if (direction) setSplitDirection(direction);
        if (columns) setSplitColumns(columns);
        setSplit(true);
        assignToPane(result.id, pane);
      }
      selectInPane(pane, result.id);
      setMaximized(false);
    } catch (e) {
      setError(e);
    } finally {
      setCreating(false);
    }
  }
  async function attachTmux(name: string, source: string) {
    if (creating || restoring || state !== 'connected' || terminals.length >= 16) {
      setError(uiMessage('files:finishConnectingOrRestoringOrCloseExcessTerminals'));
      return false;
    }
    setCreating(true);
    setError('');
    const request = CreateTmuxTerminal(sessionID, name);
    tmuxRequest.current = request;
    try {
      const result = await request;
      if (disposed.current || instance.current !== sessionID) {
        await CloseTerminal(result.id);
        return false;
      }
      terminalOwners.current.set(result.id, sessionID);
      tmuxAttached.current.add(result.id);
      const placeholder = !!tmuxBindings[source] && !tmuxAttached.current.has(source);
      setTmuxBindings((previous) => {
        const next = { ...previous, [result.id]: name };
        if (placeholder) delete next[source];
        return next;
      });
      setTerminals((previous) => [
        ...previous.filter((terminal) => !placeholder || terminal !== source),
        result.id,
      ]);
      const pane = paneFor(source);
      assignToPane(result.id, pane);
      selectInPane(pane, result.id);
      setMaximized(false);
      return true;
    } catch (e) {
      if (!disposed.current && instance.current === sessionID) setError(e);
      return false;
    } finally {
      if (tmuxRequest.current === request) tmuxRequest.current = undefined;
      setCreating(false);
    }
  }
  function unbindTmux(terminal: string) {
    setTmuxBindings((previous) => {
      const next = { ...previous };
      delete next[terminal];
      return next;
    });
  }
  function selectAfterClose(path: string) {
    tabHistory.current.delete(path);
    if (path !== active) return;
    const remaining = tabIDs.filter((id) => id !== path);
    const recent = Array.from(tabHistory.current).reverse();
    const next =
      recent.find((id) => remaining.includes(id) && paneFor(id) === activePane) ||
      remaining.find((id) => paneFor(id) === activePane) ||
      paneSelected.find((id) => id && id !== path);
    if (!next) return;
    selectInPane(paneFor(next), next);
    requestAnimationFrame(() => focusTab(next));
  }

  function close(path: string, discard = false, replacing = false) {
    const draft = draftsRef.current.find((d) => d.path === path);
    if (draft?.saving) return;
    if (!discard && draft && isDirty(draft)) {
      setClosing(path);
      return;
    }
    if (!replacing) selectAfterClose(path);
    if (previewPath === path) setPreviewPath('');
    clearDownloadError(path);
    const request = reads.current.get(path);
    reads.current.delete(path);
    request?.cancel();
    setFileViews((previous) => {
      const next = { ...previous };
      delete next[path];
      return next;
    });
    setFileJump((previous) => (previous?.path === path ? undefined : previous));
    setMarkdownAnchor((previous) => (previous?.path === path ? undefined : previous));
    updateDrafts((prev) => prev.filter((d) => d.path !== path));
    setFileOrder((prev) => prev.filter((p) => p !== path));
    setPendingErrors((prev) => {
      const next = { ...prev };
      delete next[path];
      return next;
    });
    setClosing('');
  }
  const closingDraft = drafts.find((d) => d.path === closing);
  function activate(path: string) {
    setActive(path);
    requestAnimationFrame(() => focusTab(path));
  }
  function focusTerminal() {
    if (restoring || creating) return;
    setNarrowPanel(null);
    const terminal =
      [...tabHistory.current].reverse().find((id) => terminals.includes(id)) ?? terminals[0];
    if (terminal) activate(terminal);
    else void newTerminal();
  }
  const stacked =
    split &&
    !splitColumns &&
    splitDirection === 'rows' &&
    !!terminals.length &&
    !!workspace.fileOrder.length &&
    terminals.every((id) => paneFor(id) === 1) &&
    workspace.fileOrder.every((id) => paneFor(id) === 0) &&
    !workspace.maximized;
  function toggleBottomTerminal() {
    if (creating || restoring) return;
    if (!workspace.fileOrder.length) return focusTerminal();
    if (!terminals.length) {
      if (!split) void newTerminal(1, 'rows');
      else void newTerminal();
      return;
    }
    if (stacked) panes.mergePanes(paneSelected[0]);
    else panes.pairFileAndTerminal('rows');
  }
  function paneActivation(path: string) {
    function activatePane(
      event: React.FocusEvent<HTMLDivElement> | React.MouseEvent<HTMLDivElement>,
    ) {
      const target = event.target;
      if (!(target instanceof Element) || !event.currentTarget.contains(target)) return;
      // Keep a pointer press on a toolbar control intact until it dispatches its click.
      if (
        event.type === 'focus' &&
        target.closest('button, [role=button]') &&
        !target.matches(':focus-visible')
      )
        return;
      setActivePane(paneFor(path));
    }
    return { onFocusCapture: activatePane, onClickCapture: activatePane };
  }
  function closeTab(path: string) {
    if (!terminals.includes(path)) {
      close(path);
      return;
    }
    selectAfterClose(path);
    terminalOwners.current.delete(path);
    workspace.terminalShells.current.delete(path);
    tmuxAttached.current.delete(path);
    unbindTmux(path);
    setTerminals((prev) => prev.filter((t) => t !== path));
  }
  function workspaceAction(action: 'switchPane' | 'closeContent' | 'newTerminal') {
    if (restoring) return true;
    if (toolView) {
      if (action === 'closeContent') setNarrowPanel(null);
      return true;
    }
    if (action === 'newTerminal') void newTerminal();
    if (action === 'closeContent') {
      if (!active) return false;
      closeTab(active);
    }
    if (action === 'switchPane' && split) {
      const offset = paneSelected
        .slice(activePane + 1)
        .concat(paneSelected.slice(0, activePane))
        .findIndex(Boolean);
      if (offset >= 0) {
        const pane = (activePane + offset + 1) % paneSelected.length;
        setActivePane(pane);
        requestAnimationFrame(() => focusTab(paneSelected[pane]));
      }
    }
    return true;
  }
  return {
    newTerminal,
    stacked,
    toggleBottomTerminal,
    attachTmux,
    unbindTmux,
    activate,
    close,
    workspaceAction,
    closingDraft,
    paneActivation,
    closeTab,
  };
}
