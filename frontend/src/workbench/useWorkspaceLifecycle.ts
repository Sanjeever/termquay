import type useWorkbenchState from './useWorkbenchState';
import {
  loadSSHWorkspace,
  loadRDPView,
  commandTasksTabID,
  agentTabID,
  logsTabID,
  dockerTabID,
  filesTabID,
} from './workspaceModules';

import { message as uiMessage } from '../i18n/messages.ts';
import { createRef, useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import {
  GetConnectionPreferences,
  RecordConnectionSuccess,
  SetRDPResolution,
} from '../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type {
  WorkspaceLayout,
  WorkspaceLayoutEntry,
} from '../../bindings/github.com/Sanjeever/termquay/internal/app/models';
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
    demoScene,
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
    setTransfersOpen,
    setFilesTransfersOpen,
    recentWorkspaces,
    filesTab,
    setFilesTab,
    setFilesRequest,
    commandTasksTab,
    setCommandTasksTab,
    agentTab,
    setAgentTab,
    logsTab,
    setLogsTab,
    setLogsRequest,
    commandRuns,
    dockerTab,
    setDockerTab,
    setDockerResource,
    lastSSH,
    localOpening,
    latestWorkspaces,
    tabNavigation,
    recovery,
    workspaceRestore,
    restoreDialog,
    setRestoreDialog,
    workspaceSetLayout,
    setWorkspaceSetLayout,
    restorePrompted,
    select,
    exitDemo,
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
  function manageWorkspaceSets() {
    const layout = captureWorkspaceLayout();
    if (!layout) {
      setPreferenceError(uiMessage('common:workspaceLayoutIsNotReadyTryAgainShortly'));
      return;
    }
    setWorkspaceSetLayout(layout);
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
    activeTasks: commandRuns.active,
    flushLocalState,
    beforeQuit: () => {
      if (demoScene) exitDemo();
    },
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
    if (
      demoScene ||
      workspaceSetLayout ||
      restorePrompted.current ||
      !catalog ||
      !workspaceRestore.startup
    )
      return;
    restorePrompted.current = true;
    if (workspaceRestore.startup.entries?.length && !workspaces.length && !dialog && !settings)
      setRestoreDialog(workspaceRestore.startup);
  }, [
    catalog,
    setRestoreDialog,
    restorePrompted,
    workspaceRestore.startup,
    demoScene,
    workspaceSetLayout,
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
    if ([agentTabID, logsTabID, commandTasksTabID, dockerTabID, filesTabID].includes(id)) {
      if (id === agentTabID) setAgentTab(false);
      if (id === filesTabID) {
        setFilesTab(false);
        setFilesRequest(undefined);
        setFilesTransfersOpen(false);
        setTransfersOpen(false);
      }
      if (id === logsTabID) {
        setLogsTab(false);
        setLogsRequest(undefined);
      }
      if (id === commandTasksTabID) setCommandTasksTab(false);
      if (id === dockerTabID) {
        setDockerTab(false);
        setDockerResource(undefined);
      }
      if (active === id)
        select(
          recentWorkspaces.current.find(
            (value) =>
              value !== id &&
              (workspaces.some((workspace) => workspace.id === value) ||
                (commandTasksTab && value === commandTasksTabID) ||
                (agentTab && value === agentTabID) ||
                (logsTab && value === logsTabID) ||
                (dockerTab && value === dockerTabID) ||
                (filesTab && value === filesTabID)),
          ) || '',
          keyboard,
        );
      return;
    }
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
  async function openWorkspaceSet(layout: WorkspaceLayout) {
    if (attempt.busy || localOpening.current)
      throw uiMessage('common:waitForTheCurrentConnectionOrLocalTerminal');
    const entries = layout.entries || [];
    const ids = new Map(entries.map((entry) => [entry.id, crypto.randomUUID()]));
    await restoreWorkspaces(
      entries.map((entry) => ({ ...entry, id: ids.get(entry.id)! })),
      ids.get(layout.active),
    );
  }
  return {
    attempt,
    notifyLocalState,
    manageWorkspaceSets,
    workbenchClose,
    remove,
    closing,
    quitConfirm,
    restarting,
    closeWorkspace,
    saveRDPResolution,
    restoreWorkspaces,
    openWorkspaceSet,
  };
}
