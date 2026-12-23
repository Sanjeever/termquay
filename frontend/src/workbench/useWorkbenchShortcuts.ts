import type useWorkbenchState from './useWorkbenchState';
import type useWorkspaceLifecycle from './useWorkspaceLifecycle';
import type useLocalShells from './useLocalShells';
import type useWorkspaceConnections from './useWorkspaceConnections';

import { useEffect, useRef } from 'react';
import { eventShortcut, shortcutKey, shortcutDefinitions } from '../lib/shortcuts';

export default function useWorkbenchShortcuts(
  state: ReturnType<typeof useWorkbenchState>,
  lifecycle: ReturnType<typeof useWorkspaceLifecycle>,
  shells: ReturnType<typeof useLocalShells>,
  connections: ReturnType<typeof useWorkspaceConnections>,
) {
  const {
    workspaces,
    active,
    dialog,
    rdpStart,
    settings,
    setSettings,
    palette,
    setPalette,
    setPaletteScope,
    setPaletteQuery,
    snippetInsert,
    shortcuts,
    current,
    focusedWorkspace,
    tabNavigation,
    restoreDialog,
    select,
    locked,
  } = state;
  const { closing, quitConfirm, restarting, closeWorkspace, attempt } = lifecycle;
  const { closeCurrentTab, newTerminal, newLocalTerminal } = shells;
  const { openDialog } = connections;
  useEffect(() => {
    if (
      dialog ||
      rdpStart ||
      restoreDialog ||
      snippetInsert ||
      attempt.trust ||
      closing ||
      quitConfirm ||
      palette ||
      settings
    )
      return;
    if (tabNavigation.current) {
      tabNavigation.current = false;
      return;
    }
    const frame = requestAnimationFrame(() => {
      const workspace = focusedWorkspace.current;
      if (workspace?.rdp) workspace.view?.current?.focus();
      else workspace?.ssh?.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [
    active,
    focusedWorkspace,
    tabNavigation,
    dialog,
    rdpStart,
    restoreDialog,
    snippetInsert,
    attempt.trust,
    closing,
    quitConfirm,
    palette,
    settings,
  ]);
  const shortcutActions = useRef({
    sshAction: state.sshAction,
    openDialog,
    newTerminal,
    newLocalTerminal,
    closeCurrentTab,
    closeWorkspace,
  });
  shortcutActions.current = {
    sshAction: state.sshAction,
    openDialog,
    newTerminal,
    newLocalTerminal,
    closeCurrentTab,
    closeWorkspace,
  };
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (
        locked.current ||
        event.isComposing ||
        event.keyCode === 229 ||
        dialog ||
        attempt.trust ||
        closing ||
        quitConfirm ||
        restarting
      )
        return;
      const path = event.composedPath();
      if (
        path.some(
          (target) =>
            target instanceof HTMLElement && target.matches('[role=dialog], .shortcut-recorder'),
        )
      )
        return;
      if (
        path.some((target) => target instanceof HTMLElement && target.matches('.rdp-canvas')) &&
        path.some(
          (target) =>
            target instanceof HTMLElement &&
            target.matches('.rdp-view[data-keyboard-target=remote]'),
        )
      )
        return;
      const key = eventShortcut(event);
      if (!key) return;
      const terminal =
        !settings &&
        !!(current?.ssh || current?.local) &&
        path.some((target) => target instanceof HTMLElement && target.matches('.xterm'));
      const action = shortcutDefinitions.find(
        (d) =>
          shortcutKey(shortcuts[d.id]) === key &&
          (d.id !== 'lineBreak' || current?.local) &&
          ((d.id !== 'focusRemotePath' && d.id !== 'toggleAI') || current?.ssh) &&
          (d.scope === 'app' ||
            (d.scope === 'ssh' && !settings && current?.ssh && !current.docker?.open) ||
            (d.scope === 'workspace' && !settings && (current?.ssh || current?.local)) ||
            (d.scope === 'local' && !settings && current?.local) ||
            (terminal && d.scope === 'terminal')),
      );
      if (!action) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat) return;
      if (action.scope === 'ssh') shortcutActions.current.sshAction(action.id);
      else if (action.id === 'palette' || action.id === 'quickOpen') {
        setPaletteScope(action.id === 'palette' ? 'command' : 'all');
        setPaletteQuery('');
        setPalette((prev) => !prev);
      } else if (action.id === 'settings') setSettings(true);
      else if (action.id === 'newConnection') shortcutActions.current.openDialog(false);
      else if (action.id === 'newTerminal') shortcutActions.current.newTerminal();
      else if (action.id === 'newLocalTerminal') shortcutActions.current.newLocalTerminal();
      else if (action.id === 'workspaceSearch') {
        setPaletteScope('workspace');
        setPaletteQuery('');
        setPalette(true);
      } else if (action.id === 'closeTab') shortcutActions.current.closeCurrentTab();
      else if (action.id === 'closeWorkspace') shortcutActions.current.closeWorkspace();
      else if (action.id === 'focusRemotePath') current?.ssh?.current?.showFiles(true);
      else if (action.id === 'toggleAI') current?.ssh?.current?.toggleAI();
      else if (action.id === 'nextWorkspace' || action.id === 'previousWorkspace') {
        const ids = workspaces.map((w) => w.id);
        if (!ids.length) return;
        const position = active ? ids.indexOf(active) : action.id === 'nextWorkspace' ? -1 : 0;
        select(
          ids[(position + (action.id === 'nextWorkspace' ? 1 : -1) + ids.length) % ids.length],
        );
      } else if (action.scope === 'workspace' || action.scope === 'local') {
        if (current?.local) current.local.terminal.current?.workspaceAction(action.id);
        else if (action.scope === 'workspace') current?.ssh?.current?.workspaceAction(action.id);
      } else if (action.scope === 'terminal') {
        if (current?.local) current.local.terminal.current?.action(action.id);
        else current?.ssh?.current?.terminalAction(action.id);
      }
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [
    dialog,
    setPaletteQuery,
    setSettings,
    setPalette,
    select,
    setPaletteScope,
    attempt.trust,
    closing,
    quitConfirm,
    restarting,
    shortcuts,
    settings,
    current,
    workspaces,
    active,
    locked,
  ]);
  return { shortcutActions };
}
