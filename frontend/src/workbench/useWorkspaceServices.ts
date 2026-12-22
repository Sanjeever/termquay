import type useWorkbenchState from './useWorkbenchState';
import type useWorkspaceLifecycle from './useWorkspaceLifecycle';
import type useWorkbenchShortcuts from './useWorkbenchShortcuts';
import type useWorkspaceConnections from './useWorkspaceConnections';

import { message as uiMessage } from '../i18n/messages.ts';
import { useMessageState } from '../i18n/useMessageState.ts';
import { useEffect, useRef, useState } from 'react';
import { Browser } from '@wailsio/runtime';
import { ListSnippets } from '../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type {
  ConnectionResource,
  TunnelPreset,
} from '../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import {
  ListServiceEntries,
  ListTunnels,
  StartTunnel,
} from '../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';

export default function useWorkspaceServices(
  state: ReturnType<typeof useWorkbenchState>,
  lifecycle: ReturnType<typeof useWorkspaceLifecycle>,
  keyboard: ReturnType<typeof useWorkbenchShortcuts>,
  connections: ReturnType<typeof useWorkspaceConnections>,
) {
  const {
    workspaces,
    catalog,
    backgroundReady,
    setPreferenceError,
    palette,
    setSnippetInsert,
    playbookConnection,
    setPlaybookConnection,
    resourceRequest,
    setResourceRequest,
    lastSSH,
    latestWorkspaces,
    select,
    openCommandTasks,
  } = state;
  const { attempt } = lifecycle;
  const { shortcutActions } = keyboard;
  const { connect, sameTarget } = connections;
  const [servicesOpen, setServicesOpen] = useState(false);
  const [services, setServices] = useState<TunnelPreset[]>([]);
  const [serviceError, setServiceError] = useMessageState('');
  const serviceOpening = useRef(false);
  const serviceRequest = useRef<ReturnType<typeof StartTunnel>>();
  useEffect(() => {
    if (!catalog || (!backgroundReady && !palette && !servicesOpen)) return;
    let ended = false;
    const request = ListServiceEntries();
    request
      .then((values) => {
        if (!ended) {
          setServices(values || []);
          setServiceError('');
        }
      })
      .catch((e) => {
        if (!ended) setServiceError(e);
      });
    return () => {
      ended = true;
      request.cancel();
    };
  }, [catalog, palette, servicesOpen, backgroundReady, setServiceError]);
  useEffect(
    () => () => {
      serviceRequest.current?.cancel();
    },
    [],
  );
  async function openService(entry: TunnelPreset) {
    if (serviceOpening.current || attempt.busy)
      throw uiMessage('common:waitForTheCurrentConnectionOrServiceStartup');
    const connection = catalog?.connections.find(
      (c) => c.id === entry.connection_id && c.protocol === 'ssh',
    );
    if (!connection) throw uiMessage('common:theServiceSSSHConnectionWasDeleted');
    serviceOpening.current = true;
    try {
      const workspace = latestWorkspaces.current.find(
        (w) =>
          w.connectionID === entry.connection_id &&
          w.ssh &&
          w.sessionID &&
          w.state === 'connected' &&
          w.connection &&
          sameTarget(w.connection, connection),
      );
      let session = workspace?.sessionID;
      if (!session) {
        setServicesOpen(false);
        const previous = latestWorkspaces.current.find(
          (w) => w.connectionID === entry.connection_id && w.ssh,
        );
        if (
          !(await connect(connection, undefined, previous?.id)) ||
          lastSSH.current?.connectionID !== connection.id
        )
          throw uiMessage('common:theServiceHostIsNotConnected');
        session = lastSSH.current.id;
      }
      const tunnels = (await ListTunnels(session)) || [];
      let tunnel = tunnels.find(
        (t) =>
          t.info.state === 'running' &&
          t.spec.kind === 'local' &&
          t.spec.bind_host === entry.spec.bind_host &&
          t.spec.bind_port === entry.spec.bind_port &&
          t.spec.target_host === entry.spec.target_host &&
          t.spec.target_port === entry.spec.target_port &&
          !t.spec.allow_public,
      );
      if (!tunnel) {
        const request = StartTunnel(session, entry.spec);
        serviceRequest.current = request;
        tunnel = await request;
      }
      if (entry.service_type === 'address')
        await navigator.clipboard.writeText(tunnel.info.address);
      else {
        const url = new URL(`${entry.service_type}://${tunnel.info.address}`);
        const path = new URL(entry.url_path || '/', url);
        if (path.origin !== url.origin)
          throw uiMessage('common:theServiceURLPathChangedTheDestination');
        await Browser.OpenURL(path.toString());
      }
      setServiceError('');
    } catch (e) {
      setPreferenceError(e);
      throw e;
    } finally {
      serviceRequest.current = undefined;
      serviceOpening.current = false;
    }
  }
  async function openPlaybookResource(resource: ConnectionResource) {
    if (!playbookConnection) return;
    const connection = catalog?.connections.find((item) => item.id === playbookConnection.id);
    if (!connection || connection.protocol !== 'ssh')
      throw uiMessage('common:quickResourcesRequireAValidSSHConnection');
    if (resource.kind === 'tunnel') {
      const entry = services.find(
        (item) => item.connection_id === connection.id && item.name === resource.target,
      );
      if (!entry) throw uiMessage('common:theRemoteServiceReferenceIsNoLongerValid');
      setPlaybookConnection(undefined);
      await openService(entry);
      return;
    }
    if (resource.kind === 'task') {
      setPlaybookConnection(undefined);
      openCommandTasks('execute', undefined, resource.target);
      return;
    }
    const workspace = latestWorkspaces.current.find(
      (item) =>
        item.ssh &&
        item.connectionID === connection.id &&
        item.state === 'connected' &&
        item.connection &&
        sameTarget(item.connection, connection),
    );
    let session = workspace?.sessionID;
    if (!workspace) {
      setPlaybookConnection(undefined);
      if (!(await connect(connection)))
        throw uiMessage('common:connectionIncompleteReviewTheConnectionError');
      session = lastSSH.current?.connectionID === connection.id ? lastSSH.current.id : undefined;
    }
    if (!session) throw uiMessage('common:theQuickResourceSSSHSessionIsNo');
    setResourceRequest({ session, resource });
  }
  useEffect(() => {
    if (!resourceRequest) return;
    const workspace = workspaces.find(
      (item) => item.ssh && item.sessionID === resourceRequest.session,
    );
    if (workspace?.state === 'disconnected') {
      setResourceRequest(undefined);
      setPreferenceError(uiMessage('common:theQuickResourceSSSHSessionDisconnected'));
      return;
    }
    if (workspace?.state !== 'connected' || !workspace.ssh?.current) return;
    setResourceRequest(undefined);
    select(workspace.id);
    const resource = resourceRequest.resource;
    if (resource.kind === 'container')
      shortcutActions.current.openDocker(workspace.sessionID!, resource.target);
    else if (resource.kind === 'snippet') {
      void ListSnippets()
        .then((items) => {
          const snippet = items?.find((item) => item.id === resource.target);
          const terminal = workspace.ssh?.current?.insertionTarget();
          if (!snippet) throw uiMessage('common:theSnippetReferenceIsNoLongerValidEdit');
          if (!terminal) throw uiMessage('common:selectAnInteractiveTerminalBeforeOpeningASnippet');
          setSnippetInsert({ snippet, workspace: workspace.id, terminal });
        })
        .catch((e) => setPreferenceError(e));
    } else
      void workspace.ssh.current
        .openResource(resource.kind, resource.target)
        .catch((e) => setPreferenceError(e));
  }, [
    resourceRequest,
    workspaces,
    setPreferenceError,
    select,
    setSnippetInsert,
    shortcutActions,
    setResourceRequest,
  ]);
  return {
    servicesOpen,
    setServicesOpen,
    services,
    setServices,
    serviceError,
    setServiceError,
    openService,
    openPlaybookResource,
  };
}
