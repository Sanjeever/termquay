import type useWorkbenchState from './useWorkbenchState';
import { loadSSHWorkspace, loadRDPView } from './workspaceModules';

import { message as uiMessage } from '../i18n/messages.ts';
import { createRef, useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import {
  GetConnectionPreferences,
  RecordConnectionSuccess,
  SetRDPResolution,
} from '../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type { WorkspaceLayoutEntry } from '../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import type { Connection } from '../../bindings/github.com/Sanjeever/termquay/internal/store/models';
import type { SSHWorkspaceHandle } from '../features/files/SSHWorkspace';
import type { RDPHandle } from '../features/rdp/RDPView';
import { SavePortableUI } from '../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import { capturePortableUI } from '../features/settings/portable';
import useConnectionAttempt from '../features/connections/useConnectionAttempt';
import { nextWorkspaceAfterClose } from '../lib/workspaces';
import type { Workspace } from '../features/workspaces/workspace';
import { captureWorkspaceLayout as captureLayout } from '../features/workspaces/workspaceLayout';
import useWorkbenchClose from '../features/workspaces/useWorkbenchClose';

export default function useWorkspaceLifecycle(state: ReturnType<typeof useWorkbenchState>) {
  const {
    workspaces,
    setWorkspaces,
    active,
    setActive,
    catalog,
    appLock,
    preferences,
    setPreferences,
    setPreferenceError,
    setPortableError,
    portableGeneration,
    dialog,
    settings,
    recentWorkspaces,
    lastSSH,
    latestWorkspaces,
    tabNavigation,
    recovery,
    workspaceRestore,
    restoreDialog,
    setRestoreDialog,
    restorePrompted,
    select,
  } = state;
  function notifyRecovery(items = latestWorkspaces.current) {
    if (!recovery.enabled) return;
    recovery.queue(
      items.flatMap((w) => {
        const documents = w.ssh?.current?.recoveryDrafts();
        return documents ? [{ workspace: w.id, name: w.name, documents }] : [];
      }),
    );
  }
  function captureWorkspaceLayout(items = latestWorkspaces.current) {
    return captureLayout(items, active);
  }
  function notifyLocalState(items = latestWorkspaces.current) {
    notifyRecovery(items);
    const layout = captureWorkspaceLayout(items);
    if (layout) workspaceRestore.queue(layout);
  }
  async function flushLocalState() {
    if (!catalog) return;
    notifyLocalState();
    await workspaceRestore.flush();
    await recovery.flush();
    ++portableGeneration.current;
    await SavePortableUI(capturePortableUI());
    setPortableError('');
  }
  const workbenchClose = useWorkbenchClose({
    locked: !!appLock.status?.locked,
    workspaces,
    activeTasks: state.transfers.items.filter((item) => ['queued', 'running'].includes(item.state))
      .length,
    flushLocalState,
    remove,
    select,
    onError: setPreferenceError,
  });
  const { closing, quitConfirm, restarting } = workbenchClose;
  const localStateChanged = useRef(notifyLocalState);
  localStateChanged.current = notifyLocalState;
  useEffect(() => {
    localStateChanged.current();
  }, [workspaces, active, recovery.enabled, workspaceRestore.startup]);
  useEffect(() => {
    if (restorePrompted.current || !catalog || !workspaceRestore.startup) return;
    restorePrompted.current = true;
    if (workspaceRestore.startup.entries?.length && !workspaces.length && !dialog && !settings)
      setRestoreDialog(workspaceRestore.startup);
  }, [
    catalog,
    setRestoreDialog,
    restorePrompted,
    workspaceRestore.startup,
    workspaces.length,
    settings,
    dialog,
  ]);

  function remove(id: string, keyboard = false) {
    const local = latestWorkspaces.current.find((workspace) => workspace.id === id)?.local;
    attempt.cancelWorkspace(id);
    latestWorkspaces.current.find((w) => w.id === id)?.view?.current?.cancel();
    notifyLocalState(latestWorkspaces.current.filter((w) => w.id !== id));
    setWorkspaces((prev) => prev.filter((w) => w.id !== id));
    setActive((prev) =>
      nextWorkspaceAfterClose(latestWorkspaces.current, prev, id, recentWorkspaces.current),
    );
    if (keyboard && !local) {
      tabNavigation.current = true;
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLElement>('.workspace-tabs [role=tab][aria-selected=true]')
          ?.focus(),
      );
    }
    if (local) tabNavigation.current = false;
  }
  function closeWorkspace(id = active, keyboard = true) {
    if (id) workbenchClose.requestClose(id, keyboard);
  }
  async function recordSuccess(id: string) {
    if (!id) return;
    try {
      await RecordConnectionSuccess(id);
      setPreferences((await GetConnectionPreferences()) || {});
    } catch (e) {
      setPreferenceError(uiMessage('common:couldNotRecordTheRecentConnection', { value1: e }));
    }
  }
  async function saveRDPResolution(id: string, value: string) {
    if (!id) return;
    await SetRDPResolution(id, value);
    setPreferences((await GetConnectionPreferences()) || {});
  }
  const attempt = useConnectionAttempt(
    (id, connection, reuse, automatic, route) => {
      if (reuse && !latestWorkspaces.current.some((w) => w.id === reuse))
        throw uiMessage('common:workspaceClosed');
      if (!reuse && latestWorkspaces.current.length >= 16)
        throw uiMessage('common:openWorkspaceLimitReached16');
      lastSSH.current = { id, connectionID: connection.id };
      setWorkspaces((prev) =>
        reuse
          ? prev.map((w) =>
              w.id === reuse
                ? {
                    ...w,
                    sessionID: id,
                    connection,
                    route,
                    connectionID: connection.id,
                    restored: false,
                  }
                : w,
            )
          : [
              ...prev,
              {
                id,
                sessionID: id,
                connection,
                route,
                connectionID: connection.id,
                name: connection.name,
                ssh: createRef<SSHWorkspaceHandle>(),
              },
            ],
      );
      if (!automatic) select(reuse || id);
      void recordSuccess(connection.id);
    },
    (
      connection,
      reuse,
      options = {
        clipboard: false,
        resolution: preferences[connection.id]?.rdp_resolution || 'dynamic',
      },
    ) => {
      if (!reuse && latestWorkspaces.current.length >= 16)
        throw uiMessage('common:openWorkspaceLimitReached16');
      const id = reuse || crypto.randomUUID();
      flushSync(() => {
        setWorkspaces((prev) =>
          reuse
            ? prev.map((w) =>
                w.id === id
                  ? {
                      ...w,
                      connection,
                      connectionID: connection.id,
                      restored: false,
                      rdp: { connection, options },
                    }
                  : w,
              )
            : [
                ...prev,
                {
                  id,
                  connectionID: connection.id,
                  name: connection.name,
                  rdp: { connection, options },
                  view: createRef<RDPHandle>(),
                },
              ],
        );
        select(id);
      });
      return id;
    },
    async (id, grant, username, password, domain) => {
      flushSync(() =>
        setWorkspaces((prev) =>
          prev.map((w) => (w.id === id ? { ...w, rdp: { ...w.rdp!, grant } } : w)),
        ),
      );
      const view = latestWorkspaces.current.find((w) => w.id === id)?.view?.current;
      if (!view) throw uiMessage('common:workspaceClosed');
      await view.connect(username, password, domain);
      const connectionID = latestWorkspaces.current.find((w) => w.id === id)?.connectionID;
      if (connectionID) void recordSuccess(connectionID);
    },
    (id, error) =>
      setWorkspaces((prev) =>
        prev.map((w) => (w.id === id ? { ...w, rdp: { ...w.rdp!, error } } : w)),
      ),
    (id) => latestWorkspaces.current.find((w) => w.id === id)?.view?.current?.cancel(),
    remove,
    loadSSHWorkspace,
    loadRDPView,
  );

  async function restoreWorkspaces(
    entries: WorkspaceLayoutEntry[],
    preferredActive = restoreDialog?.active,
  ) {
    await recovery.flush();
    const currentIDs = new Set(latestWorkspaces.current.map((w) => w.id));
    const values = entries.filter((e) => !currentIDs.has(e.id));
    if (values.length + currentIDs.size > 16) throw uiMessage('common:openWorkspaceLimitReached16');
    const restored: Workspace[] = values.map((e) => {
      const c: Connection = { ...e.target, id: e.connection_id, group_id: '', credential_id: '' };
      return {
        id: e.id,
        connectionID: e.connection_id,
        connection: c,
        name: e.name,
        state: 'not-connected',
        restored: true,
        ...(c.protocol === 'ssh'
          ? { ssh: createRef<SSHWorkspaceHandle>(), restore: e.ssh || undefined }
          : {
              rdp: {
                connection: c,
                options: {
                  clipboard: false,
                  resolution: preferences[c.id]?.rdp_resolution || 'dynamic',
                },
              },
              view: createRef<RDPHandle>(),
            }),
      };
    });
    setWorkspaces((prev) => [...prev, ...restored]);
    if (restored.length)
      select(restored.some((w) => w.id === preferredActive) ? preferredActive! : restored[0].id);
  }
  return {
    attempt,
    notifyLocalState,
    workbenchClose,
    remove,
    closing,
    quitConfirm,
    restarting,
    closeWorkspace,
    saveRDPResolution,
    restoreWorkspaces,
  };
}
