import type useWorkbenchState from './useWorkbenchState';
import type useWorkspaceLifecycle from './useWorkspaceLifecycle';
import { commandTasksTabID } from './workspaceModules';

import { t as translate } from '../i18n/index.ts';
import { message as uiMessage } from '../i18n/messages.ts';
import { useMemo } from 'react';
import type { Connection } from '../../bindings/github.com/Sanjeever/termquay/internal/store/models';
import type { RDPOptions } from '../features/rdp/RDPView';
import type { CommandTarget } from '../features/terminal/CommandTargets';
import type { Workspace } from '../features/workspaces/workspace';

export default function useWorkspaceConnections(
  state: ReturnType<typeof useWorkbenchState>,
  lifecycle: ReturnType<typeof useWorkspaceLifecycle>,
) {
  const {
    workspaces,
    active,
    catalog,
    preferences,
    setPreferenceError,
    setDialog,
    setRDPStart,
    recentWorkspaces,
    setCommandTasksTab,
    lastSSH,
    localOpening,
    latestWorkspaces,
    select,
    openCommandTasks,
  } = state;
  const { attempt } = lifecycle;
  function openDialog(temporary: boolean, connection?: Connection) {
    if (attempt.busy) return;
    attempt.clearError();
    setDialog({
      temporary,
      connection,
      rdpOptions: {
        clipboard: false,
        resolution: preferences[connection?.id || '']?.rdp_resolution || 'dynamic',
      },
    });
  }
  function openSaved(c: Connection, another = false, clientOverride?: string) {
    const client = clientOverride || preferences[c.id]?.rdp_client || 'internal';
    if (c.protocol === 'rdp' && clientOverride === 'system' && !attempt.busy) {
      void attempt.start(c, undefined, undefined, {
        client,
        clipboard: false,
        resolution: preferences[c.id]?.rdp_resolution || 'dynamic',
      });
      return;
    }
    const matching =
      client !== 'system' && !another ? workspaces.filter((w) => w.connectionID === c.id) : [];
    const existing =
      matching.find((w) => w.id === active) ||
      recentWorkspaces.current.map((id) => matching.find((w) => w.id === id)).find(Boolean) ||
      matching[0];
    if (existing) {
      select(existing.id);
      return;
    }
    if (c.protocol === 'rdp' && !attempt.busy) {
      setRDPStart({
        connection: c,
        options: {
          clipboard: false,
          resolution: preferences[c.id]?.rdp_resolution || 'dynamic',
          client,
        },
      });
      return;
    }
    if (!attempt.busy) void attempt.start(c);
  }
  function editRDP(w: Workspace) {
    if (attempt.busy || !w.rdp) return;
    const candidate = catalog?.connections.find((c) => c.id === w.connectionID);
    const saved =
      candidate && (!w.restored || sameTarget(candidate, w.rdp.connection)) ? candidate : undefined;
    attempt.clearError();
    setDialog({
      connection: saved || { ...w.rdp.connection, id: '', credential_id: '' },
      temporary: !saved,
      workspaceID: w.id,
      rdpOptions: w.view?.current?.options() || w.rdp.options,
    });
  }
  function retryRDP(w: Workspace) {
    const saved = catalog?.connections.find((c) => c.id === w.connectionID);
    if (saved && saved.protocol !== 'rdp') {
      setPreferenceError(uiMessage('common:theSavedProtocolHasChangedOpenANew'));
      return;
    }
    if (saved && w.restored && w.rdp && !sameTarget(saved, w.rdp.connection)) {
      setPreferenceError(uiMessage('common:theSavedDestinationHasChangedEditTheRecovery'));
      return;
    }
    if (saved)
      void attempt.start(saved, undefined, w.id, w.view?.current?.options() || w.rdp?.options);
    else editRDP(w);
  }
  async function connect(
    connection: Connection,
    auth?: Parameters<typeof attempt.start>[1],
    reuse?: string,
    options?: RDPOptions,
  ) {
    const workspace = reuse ? latestWorkspaces.current.find((w) => w.id === reuse) : undefined;
    if (reuse && !workspace) return false;
    if (
      workspace &&
      (workspace.rdp ? 'rdp' : workspace.connection?.protocol) !== connection.protocol
    ) {
      setPreferenceError(uiMessage('common:theWorkspaceProtocolCannotChangeOpenANew'));
      return false;
    }
    if (workspace?.ssh?.current && !(await workspace.ssh.current.prepareReconnect())) return false;
    return attempt.start(connection, auth, reuse, options);
  }
  function sameTarget(a: Connection, b: Connection) {
    return (
      a.protocol === b.protocol &&
      a.host === b.host &&
      a.port === b.port &&
      a.username === b.username &&
      (a.domain || '') === (b.domain || '') &&
      (a.jump_id || '') === (b.jump_id || '') &&
      (a.proxy_address || '') === (b.proxy_address || '')
    );
  }
  const taskTargets = useMemo<CommandTarget[]>(() => {
    const connected = workspaces
      .filter(
        (workspace) => workspace.ssh && workspace.sessionID && workspace.state === 'connected',
      )
      .map((workspace) => ({
        id: workspace.sessionID!,
        name: workspace.name,
        address: `${workspace.connection?.username}@${workspace.connection?.host?.includes(':') ? `[${workspace.connection.host}]` : workspace.connection?.host}:${workspace.connection?.port}`,
        connection: workspace.connection,
        preference: preferences[workspace.connectionID],
      }));
    return [
      ...connected,
      ...(catalog?.connections || [])
        .filter(
          (connection) =>
            connection.protocol === 'ssh' &&
            !connected.some(
              (target) =>
                target.connection?.id === connection.id &&
                sameTarget(target.connection, connection),
            ),
        )
        .map((connection) => ({
          id: `saved:${connection.id}`,
          name: connection.name,
          address: `${connection.username}@${connection.host.includes(':') ? `[${connection.host}]` : connection.host}:${connection.port}`,
          connection,
          preference: preferences[connection.id],
          disconnected: true,
        })),
    ];
  }, [workspaces, catalog, preferences]);
  function openConnectionTasks(ids: string[]) {
    openCommandTasks(
      'execute',
      ids.flatMap((id) => {
        const connection = catalog?.connections.find((item) => item.id === id);
        const target = taskTargets.find(
          (item) =>
            item.connection?.id === id && connection && sameTarget(item.connection, connection),
        );
        return target ? [target.id] : [];
      }),
    );
  }
  async function connectTaskTargets(targets: CommandTarget[]) {
    if (attempt.busy || localOpening.current)
      throw uiMessage('common:waitForTheCurrentConnectionToFinish');
    const connected: { before: string; target: CommandTarget }[] = [],
      failures: string[] = [];
    try {
      for (const target of targets) {
        const connection = catalog?.connections.find(
          (item) => item.id === target.connection?.id && item.protocol === 'ssh',
        );
        if (!connection) {
          failures.push(translate('common:savedConnectionDeleted', { value1: target.name }));
          continue;
        }
        const existing = latestWorkspaces.current.find(
          (item) =>
            item.ssh &&
            item.sessionID &&
            item.state === 'connected' &&
            item.connectionID === connection.id &&
            item.connection &&
            sameTarget(item.connection, connection),
        );
        let session = existing?.sessionID;
        if (!session) {
          if (!(await connect(connection))) {
            const message = attempt.lastError() || translate('common:connectionCanceled');
            failures.push(`${target.name}：${message}`);
            if (attempt.wasCanceled()) {
              failures.push(translate('common:remainingDestinationsWereNotConnected'));
              break;
            }
            continue;
          }
          session =
            lastSSH.current?.connectionID === connection.id ? lastSSH.current.id : undefined;
        }
        if (session)
          connected.push({
            before: target.id,
            target: { ...target, id: session, disconnected: false },
          });
        else
          failures.push(
            translate('common:connectionWasNotHandedOverToTheWorkspace', { value1: target.name }),
          );
      }
      return { connected, failures };
    } finally {
      setCommandTasksTab(true);
      select(commandTasksTabID);
    }
  }
  function reconnectSSH(w: Workspace) {
    const saved = catalog?.connections.find((c) => c.id === w.connectionID);
    if (saved && saved.protocol !== 'ssh') {
      setPreferenceError(uiMessage('common:theSavedProtocolHasChangedOpenANew'));
      return;
    }
    if (saved && w.restored && w.connection && !sameTarget(saved, w.connection)) {
      setPreferenceError(uiMessage('common:theSavedDestinationHasChangedReenterTheRecovery'));
      return;
    }
    if (saved) void connect(saved, undefined, w.id);
    else if (w.connection)
      setDialog({
        connection: { ...w.connection, id: '', credential_id: '' },
        temporary: true,
        workspaceID: w.id,
      });
  }
  function canAutomaticallyReconnectSSH(w: Workspace) {
    const saved = catalog?.connections.find((c) => c.id === w.connectionID);
    if (!saved || !w.connection || !sameTarget(saved, w.connection) || !w.route?.length)
      return false;
    let hop: Connection | undefined = saved;
    for (let depth = 0; hop && depth < 5; depth++) {
      const original = w.route[w.route.length - 1 - depth];
      if (
        !original ||
        hop.protocol !== 'ssh' ||
        hop.host !== original.host ||
        hop.port !== original.port ||
        hop.username !== original.username ||
        (hop.jump_id || '') !== original.jump_id ||
        (hop.proxy_address || '') !== original.proxy_address ||
        (hop.auth_method || '') !== original.auth_method ||
        (hop.identity_agent || '') !== original.identity_agent ||
        !!hop.mfa !== original.mfa ||
        (hop.certificate || '') !== original.certificate
      )
        return false;
      if (hop.mfa || hop.auth_method === 'keyboard_interactive') return false;
      if (!hop.jump_id) return depth + 1 === w.route.length;
      const jumpID = hop.jump_id;
      hop = catalog?.connections.find((c) => c.id === jumpID);
    }
    return false;
  }
  async function automaticReconnectSSH(w: Workspace) {
    if (!canAutomaticallyReconnectSSH(w)) return { ok: false, retryable: false };
    const saved = catalog!.connections.find((c) => c.id === w.connectionID)!;
    if (!(await w.ssh?.current?.prepareReconnect())) return { ok: false, retryable: false };
    const ok = await attempt.start(saved, undefined, w.id, undefined, true, w.route);
    return { ok, retryable: attempt.canRetry() };
  }
  return {
    openDialog,
    openSaved,
    editRDP,
    sameTarget,
    retryRDP,
    connect,
    taskTargets,
    openConnectionTasks,
    connectTaskTargets,
    reconnectSSH,
    canAutomaticallyReconnectSSH,
    automaticReconnectSSH,
  };
}
