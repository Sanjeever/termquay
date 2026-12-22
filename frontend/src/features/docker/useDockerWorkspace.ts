import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Events } from '@wailsio/runtime';
import {
  ChangeContainerState,
  CloseContainerTerminal,
  InspectContainer,
  ListContainers,
  OpenContainerTerminal,
  SetDockerSocket,
  StartTunnel,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type {
  Container,
  Details,
  Port,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/docker/models';
import { t as translate } from '../../i18n/index.ts';
import { message as uiMessage } from '../../i18n/messages.ts';
import { useMessageState } from '../../i18n/useMessageState.ts';
import type { LogSource } from '../logs/LogSourcePane';

export type DockerTarget = {
  id: string;
  name: string;
  address: string;
  connectionID?: string;
  socket?: string;
};
type Console = {
  id: string;
  target: DockerTarget;
  socket: string;
  container: string;
  name: string;
  shell: string;
};
export type Action = {
  target: DockerTarget;
  socket: string;
  container: Container;
  kind: 'start' | 'stop' | 'restart';
};
export const defaultSocket = '/var/run/docker.sock';
export const tabs = ['overview', 'logs', 'terminal', 'mountsAndPorts'] as const;
export function stateLabel(state: string) {
  const keys = {
    running: 'docker:stateRunning',
    exited: 'docker:stateExited',
    created: 'docker:stateCreated',
    paused: 'docker:statePaused',
    restarting: 'docker:stateRestarting',
    removing: 'docker:stateRemoving',
    dead: 'docker:stateDead',
  } as const;
  return Object.prototype.hasOwnProperty.call(keys, state)
    ? translate(keys[state as keyof typeof keys])
    : state;
}
export default function useDockerWorkspace({
  open,
  targets,
  request,
  fontSize,
  onDirectory,
  onSocketSaved,
  onLogs,
  onError,
}: {
  open: boolean;
  targets: DockerTarget[];
  request?: { workspace?: string; container?: string };
  fontSize: number;
  onDirectory(workspace: string, path: string): void;
  onSocketSaved(connection: string, socket: string): void;
  onLogs(source: LogSource): void;
  onError(error: unknown): void;
}) {
  useTranslation();
  const [target, setTarget] = useState(
    () =>
      targets.find((item) => item.id === request?.workspace) ||
      (!request?.workspace ? targets[0] : undefined),
  );
  const workspace = target?.id || '';
  const socket = target?.socket || defaultSocket;
  const owner = `${workspace}\0${socket}`;
  const live = targets.some((item) => item.id === workspace);
  const [listing, setListing] = useState<{
    owner: string;
    containers: Container[];
    selected?: string;
  }>();
  const containers = listing?.owner === owner ? listing.containers : [];
  const selected = containers.find((item) => item.id === listing?.selected);
  const selectedID = selected?.id;
  const selection = `${owner}\0${selected?.id || ''}`;
  const [inspection, setInspection] = useState<{ selection: string; value: Details }>();
  const details = inspection?.selection === selection ? inspection.value : undefined;
  const [view, setView] = useState<(typeof tabs)[number]>('overview');
  const [filter, setFilter] = useState('');
  const [stateFilter, setStateFilter] = useState('all');
  const [sidebarWidth, setSidebarWidth] = useState(280);
  const [refresh, setRefresh] = useState(0);
  const [listBusy, setListBusy] = useState(false);
  const [detailBusy, setDetailBusy] = useState(false);
  const [listError, setListError] = useMessageState('');
  const [detailError, setDetailError] = useMessageState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [socketDraft, setSocketDraft] = useState(socket);
  const [saving, setSaving] = useState(false);
  const [settingsError, setSettingsError] = useMessageState('');
  const [shell, setShell] = useState('/bin/sh');
  const [consoles, setConsoles] = useState<Console[]>([]);
  const [opening, setOpening] = useState('');
  const [terminalError, setTerminalError] = useMessageState('');
  const [action, setAction] = useState<Action>();
  const [changing, setChanging] = useState(false);
  const [completedAction, setCompletedAction] = useState<Action>();
  const [actionError, setActionError] = useMessageState('');
  const [forwarding, setForwarding] = useState(false);
  const [tunnel, setTunnel] = useState<{ selection: string; address: string }>();
  const [tunnelError, setTunnelError] = useMessageState('');
  const [visible, setVisible] = useState(document.visibilityState === 'visible');
  const [minimised, setMinimised] = useState(false);
  const active = open && visible && !minimised;
  const pending = useRef(new Set<{ cancel(): void }>());
  const mounted = useRef(true);
  const current = useRef({ owner, selection, targets });
  current.current = { owner, selection, targets };
  const requestedContainer = useRef(request?.container);
  const handledRequest = useRef<typeof request>();
  const lastList = useRef('');
  const lastDetail = useRef('');
  const consoleOpening = useRef(false);
  const currentConsole = consoles.find(
    (item) =>
      item.target.id === workspace && item.socket === socket && item.container === selected?.id,
  );

  useEffect(() => {
    mounted.current = true;
    const activeRequests = pending.current;
    return () => {
      mounted.current = false;
      activeRequests.forEach((item) => item.cancel());
    };
  }, []);
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  useEffect(() => {
    const off = [
      Events.On(Events.Types.Common.WindowMinimise, () => setMinimised(true)),
      Events.On(Events.Types.Common.WindowUnMinimise, () => setMinimised(false)),
      Events.On(Events.Types.Common.WindowRestore, () => setMinimised(false)),
    ];
    return () => off.forEach((dispose) => dispose());
  }, []);
  useEffect(() => {
    if (!request?.workspace || handledRequest.current === request) return;
    const next = targets.find((item) => item.id === request.workspace);
    if (!next) return;
    handledRequest.current = request;
    setTarget(next);
    requestedContainer.current = request.container;
    setView('overview');
    setRefresh((value) => value + 1);
  }, [request, targets]);
  useEffect(() => {
    setSocketDraft(socket);
    setSettingsError('');
  }, [workspace, socket, setSettingsError]);
  /* oxlint-disable react/exhaustive-deps -- Selection changes reset operation state; finishing an operation must retain its result and error. */
  useEffect(() => {
    setTerminalError('');
    setTunnelError('');
    if (!changing) {
      setAction(undefined);
      setActionError('');
    }
  }, [selection, setActionError, setTerminalError, setTunnelError]);
  /* oxlint-enable react/exhaustive-deps */

  useEffect(() => {
    const key = `${owner}\0${refresh}`;
    if (!active || !live || lastList.current === key) {
      setListBusy(false);
      return;
    }
    let ended = false;
    setListBusy(true);
    setListError('');
    const call = ListContainers(workspace, socket);
    call
      .then((values) => {
        if (ended) return;
        const items = values || [];
        const requested = requestedContainer.current;
        setListing((previous) => ({
          owner,
          containers: items,
          selected: requested
            ? items.find((item) => item.id === requested || item.name === requested)?.id
            : previous?.owner === owner && previous.selected
              ? items.find((item) => item.id === previous.selected)?.id
              : items[0]?.id,
        }));
        if (requested && !items.some((item) => item.id === requested || item.name === requested))
          setListError(uiMessage('docker:theContainerLinkedInThePlaybookDoesNot'));
        requestedContainer.current = undefined;
        lastList.current = key;
      })
      .catch((error) => {
        if (!ended) {
          lastList.current = key;
          setListError(error);
        }
      })
      .finally(() => {
        if (!ended) setListBusy(false);
      });
    return () => {
      ended = true;
      call.cancel();
    };
  }, [owner, workspace, socket, refresh, active, live, setListError]);

  useEffect(() => {
    const key = `${selection}\0${refresh}`;
    if (!active || !live || !selectedID || lastDetail.current === key) {
      setDetailBusy(false);
      return;
    }
    let ended = false;
    setDetailBusy(true);
    setDetailError('');
    const call = InspectContainer(workspace, socket, selectedID);
    call
      .then((value) => {
        if (!ended) {
          setInspection({ selection, value });
          lastDetail.current = key;
        }
      })
      .catch((error) => {
        if (!ended) {
          setDetailError(error);
          lastDetail.current = key;
        }
      })
      .finally(() => {
        if (!ended) setDetailBusy(false);
      });
    return () => {
      ended = true;
      call.cancel();
    };
  }, [selection, workspace, socket, selectedID, refresh, active, live, setDetailError]);

  function chooseTarget(id: string) {
    const next = targets.find((item) => item.id === id);
    if (!next) return;
    requestedContainer.current = undefined;
    setTarget(next);
    setView('overview');
    setSettingsOpen(false);
  }
  function chooseContainer(id: string) {
    setListing((previous) => previous && { ...previous, selected: id });
    setView('overview');
  }
  async function saveSocket() {
    if (!target || saving) return;
    const before = target;
    const value = socketDraft.trim() || defaultSocket;
    setSaving(true);
    setSettingsError('');
    try {
      if (before.connectionID) {
        const call = SetDockerSocket(before.connectionID, value);
        pending.current.add(call);
        try {
          await call;
        } finally {
          pending.current.delete(call);
        }
        onSocketSaved(before.connectionID, value);
      } else if (
        !value.startsWith('/') ||
        value.includes('\0') ||
        value.includes('\n') ||
        value.includes('\r')
      ) {
        throw uiMessage('backend:dockerSocketMustBeAnAbsoluteRemoteUnix');
      }
      if (
        mounted.current &&
        current.current.owner === `${before.id}\0${before.socket || defaultSocket}`
      ) {
        setTarget({ ...before, socket: value });
        setSettingsOpen(false);
      }
    } catch (error) {
      if (mounted.current) setSettingsError(error);
    } finally {
      if (mounted.current) setSaving(false);
    }
  }
  async function openConsole() {
    if (!selected || !target || !live || consoleOpening.current) return;
    if (currentConsole) {
      setView('terminal');
      return;
    }
    const before = { target, socket, container: selected.id, name: selected.name, shell };
    const key = selection;
    consoleOpening.current = true;
    setOpening(key);
    setTerminalError('');
    const call = OpenContainerTerminal(workspace, socket, selected.id, shell);
    pending.current.add(call);
    try {
      const result = await call;
      if (!mounted.current || !current.current.targets.some((item) => item.id === before.target.id))
        await CloseContainerTerminal(result.id).catch(onError);
      else {
        setConsoles((previous) => [...previous, { ...before, id: result.id }]);
        if (current.current.selection === key) setView('terminal');
      }
    } catch (error) {
      if (mounted.current) setTerminalError(error);
    } finally {
      pending.current.delete(call);
      consoleOpening.current = false;
      if (mounted.current) setOpening('');
    }
  }
  async function closeConsole(item: Console) {
    try {
      await CloseContainerTerminal(item.id);
      if (mounted.current)
        setConsoles((previous) => previous.filter((value) => value.id !== item.id));
    } catch (error) {
      if (mounted.current) setTerminalError(error);
    }
  }
  function revealConsole(item: Console) {
    setTarget(item.target);
    requestedContainer.current = item.container;
    setListing((previous) =>
      previous?.owner === `${item.target.id}\0${item.socket}`
        ? { ...previous, selected: item.container }
        : previous,
    );
    setRefresh((value) => value + 1);
    setView('terminal');
  }
  async function changeState() {
    if (!action || changing || !targets.some((item) => item.id === action.target.id)) return;
    const before = action;
    setChanging(true);
    setActionError('');
    const call = ChangeContainerState(
      before.target.id,
      before.socket,
      before.container.id,
      before.kind,
    );
    pending.current.add(call);
    try {
      await call;
      if (mounted.current) {
        setAction(undefined);
        setCompletedAction(before);
        if (current.current.owner === `${before.target.id}\0${before.socket}`)
          setRefresh((value) => value + 1);
      }
    } catch (error) {
      if (mounted.current) setActionError(error);
    } finally {
      pending.current.delete(call);
      if (mounted.current) setChanging(false);
    }
  }
  async function forward(port: Port) {
    if (!live || forwarding) return;
    const key = selection;
    setForwarding(true);
    setTunnelError('');
    const call = StartTunnel(workspace, {
      kind: 'local',
      bind_host: '127.0.0.1',
      bind_port: 0,
      target_host:
        !port.ip || port.ip === '0.0.0.0' ? '127.0.0.1' : port.ip === '::' ? '::1' : port.ip,
      target_port: port.public_port,
      allow_public: false,
    });
    pending.current.add(call);
    try {
      const result = await call;
      if (mounted.current && current.current.selection === key)
        setTunnel({ selection: key, address: result.info.address });
    } catch (error) {
      if (mounted.current) setTunnelError(error);
    } finally {
      pending.current.delete(call);
      if (mounted.current) setForwarding(false);
    }
  }

  const groups = new Map<string, Container[]>();
  for (const item of containers) {
    if (
      (stateFilter === 'running' && item.state !== 'running') ||
      (stateFilter === 'stopped' && item.state === 'running') ||
      !`${item.name} ${item.image} ${item.project}`.toLowerCase().includes(filter.toLowerCase())
    )
      continue;
    const name = item.project || translate('docker:notInCompose');
    const group = groups.get(name);
    if (group) group.push(item);
    else groups.set(name, [item]);
  }
  const source: LogSource | undefined =
    target && selected
      ? {
          id: selection,
          workspace,
          host: `${target.name} · ${target.address}`,
          kind: 'container',
          target: selected.id,
          name: selected.name,
          socket,
        }
      : undefined;
  return {
    targets,
    fontSize,
    onDirectory,
    onLogs,
    target,
    workspace,
    socket,
    live,
    containers,
    selected,
    selection,
    details,
    view,
    setView,
    filter,
    setFilter,
    stateFilter,
    setStateFilter,
    sidebarWidth,
    setSidebarWidth,
    refresh,
    setRefresh,
    listBusy,
    detailBusy,
    listError,
    detailError,
    settingsOpen,
    setSettingsOpen,
    socketDraft,
    setSocketDraft,
    saving,
    settingsError,
    shell,
    setShell,
    consoles,
    opening,
    terminalError,
    action,
    setAction,
    changing,
    completedAction,
    actionError,
    setActionError,
    forwarding,
    tunnel,
    tunnelError,
    active,
    currentConsole,
    chooseTarget,
    chooseContainer,
    saveSocket,
    openConsole,
    closeConsole,
    revealConsole,
    changeState,
    forward,
    groups,
    source,
  };
}
