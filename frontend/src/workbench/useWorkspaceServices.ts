import type useWorkbenchState from './useWorkbenchState';
import type useWorkspaceLifecycle from './useWorkspaceLifecycle';
import type useWorkspaceConnections from './useWorkspaceConnections';

import { message as uiMessage } from '../i18n/messages.ts';
import { useMessageState } from '../i18n/useMessageState.ts';
import { useEffect, useRef, useState } from 'react';
import { Browser } from '@wailsio/runtime';
import type { TunnelPreset } from '../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import {
  ListServiceEntries,
  ListTunnels,
  StartTunnel,
} from '../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';

export default function useWorkspaceServices(
  state: ReturnType<typeof useWorkbenchState>,
  lifecycle: ReturnType<typeof useWorkspaceLifecycle>,
  connections: ReturnType<typeof useWorkspaceConnections>,
) {
  const { catalog, backgroundReady, setPreferenceError, palette, lastSSH, latestWorkspaces } =
    state;
  const { attempt } = lifecycle;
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
  async function openService(entry: TunnelPreset, requiredSession?: string) {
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
          (!requiredSession || w.sessionID === requiredSession) &&
          w.state === 'connected' &&
          w.connection &&
          sameTarget(w.connection, connection),
      );
      let session = workspace?.sessionID;
      if (!session) {
        if (requiredSession) throw uiMessage('common:theServiceHostIsNotConnected');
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
  return {
    servicesOpen,
    setServicesOpen,
    services,
    setServices,
    serviceError,
    setServiceError,
    openService,
  };
}
