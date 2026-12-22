import type useWorkbenchState from './useWorkbenchState';
import type useWorkspaceLifecycle from './useWorkspaceLifecycle';

import { message as uiMessage } from '../i18n/messages.ts';
import type { Connection } from '../../bindings/github.com/Sanjeever/termquay/internal/store/models';
import type { RDPOptions } from '../features/rdp/RDPView';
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
    latestWorkspaces,
    select,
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
    reconnectSSH,
    canAutomaticallyReconnectSSH,
    automaticReconnectSSH,
  };
}
