import type useDockerWorkspace from './useDockerWorkspace';
import { useEffect, useRef, useState } from 'react';
import { LayoutGrid, Network, ScrollText, SquareTerminal } from 'lucide-react';
import { Clipboard } from '@wailsio/runtime';
import { useMessageState } from '../../i18n/useMessageState';
import { type Action, tabs, stateLabel } from './useDockerWorkspace';

import { Button, DropdownTrigger, DropdownMenu, DropdownItem } from '../../components/ui';
import { t as translate } from '../../i18n/index.ts';
import { errorMessage, eventError } from '../../lib/errors';
import ErrorNotice from '../../components/ErrorNotice';
import IconAction from '../../components/IconAction';
import { Dropdown } from '../../components/Popover';
import SelectControl from '../../components/SelectControl';
import TerminalView from '../terminal/TerminalView';
import ContainerResources from './ContainerResources';
import ContainerLogs from './ContainerLogs';

const viewIcons = {
  overview: LayoutGrid,
  logs: ScrollText,
  terminal: SquareTerminal,
  mountsAndPorts: Network,
};

function ContainerID({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useMessageState('');
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  async function copy() {
    setError('');
    clearTimeout(timer.current);
    setCopied(false);
    try {
      await Clipboard.SetText(id);
      setCopied(true);
      timer.current = setTimeout(() => setCopied(false), 1500);
    } catch (reason) {
      setError(reason);
    }
  }
  return (
    <div className="docker-id">
      <dt>{translate('docker:containerID')}</dt>
      <dd>
        <code>{id}</code>
        <IconAction
          icon={copied ? 'check' : 'copy'}
          label={translate('docker:copyID')}
          variant="light"
          onPress={() => void copy()}
        />
        <ErrorNotice message={error} onDismiss={() => setError('')} />
      </dd>
    </div>
  );
}

export default function ContainerDetails({
  model,
}: {
  model: ReturnType<typeof useDockerWorkspace>;
}) {
  const {
    fontSize,
    onDirectory,
    target,
    workspace,
    socket,
    live,
    selected,
    selection,
    details,
    view,
    setView,
    refresh,
    detailBusy,
    detailError,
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
    openConsole,
    closeConsole,
    changeState,
    forward,
    source,
  } = model;

  return (
    <>
      <section
        className="docker-detail"
        aria-label={selected?.name || translate('docker:container')}
      >
        {selected ? (
          <>
            <header className="docker-container-header">
              <div>
                <h2>
                  {selected.name}
                  <span
                    className="docker-container-state"
                    data-running={selected.state === 'running'}
                  >
                    {stateLabel(selected.state)}
                  </span>
                </h2>
                <span className="file-path" title={selected.id}>
                  {selected.image}
                </span>
              </div>
              <IconAction
                icon="console"
                label={translate('docker:openTerminal')}
                isDisabled={!live || selected.state !== 'running' || !!opening}
                isLoading={opening === selection}
                onPress={() => void openConsole()}
              />
              <Dropdown>
                <DropdownTrigger>
                  <IconAction
                    icon="more"
                    label={translate('docker:actions')}
                    disabled={!live || changing}
                  />
                </DropdownTrigger>
                <DropdownMenu
                  aria-label={translate('docker:actions')}
                  disabledKeys={selected.state === 'running' ? ['start'] : ['stop', 'restart']}
                  onAction={(kind) => {
                    setAction({
                      target: target!,
                      socket,
                      container: selected,
                      kind: kind as Action['kind'],
                    });
                    setActionError('');
                  }}
                >
                  <DropdownItem key="start">{translate('docker:start')}</DropdownItem>
                  <DropdownItem key="stop" color="danger">
                    {translate('docker:stop')}
                  </DropdownItem>
                  <DropdownItem key="restart">{translate('docker:restart')}</DropdownItem>
                </DropdownMenu>
              </Dropdown>
            </header>
            <nav className="docker-tabs" aria-label={translate('docker:containerViews')}>
              {tabs.map((tab) => {
                const Glyph = viewIcons[tab];
                return (
                  <button
                    key={tab}
                    className="session-tool"
                    aria-current={view === tab ? 'page' : undefined}
                    onClick={() => setView(tab)}
                  >
                    <Glyph size={15} strokeWidth={1.75} aria-hidden="true" />
                    {translate(`docker:${tab}`)}
                  </button>
                );
              })}
            </nav>
          </>
        ) : (
          <div className="docker-empty">{translate('docker:selectContainer')}</div>
        )}
        {action && (
          <section
            className="docker-action-confirm"
            aria-label={translate('docker:confirmExecution')}
          >
            <p>
              {translate('docker:confirmContainerAction', {
                host: `${action.target.name} · ${action.target.address}`,
                container: action.container.name,
                action: translate(`docker:${action.kind}`),
              })}
            </p>
            <code>{action.container.id}</code>
            <ErrorNotice message={actionError} />
            <div className="button-row">
              <Button
                size="sm"
                variant="light"
                isDisabled={changing}
                onPress={() => setAction(undefined)}
              >
                {translate('docker:cancel')}
              </Button>
              <Button
                size="sm"
                color={action.kind === 'start' ? 'primary' : 'danger'}
                isLoading={changing}
                isDisabled={!live || workspace !== action.target.id || socket !== action.socket}
                onPress={() => void changeState()}
              >
                {translate('docker:confirmExecution')}
              </Button>
            </div>
          </section>
        )}
        <ErrorNotice message={terminalError} />
        {selected && (
          <div
            className="docker-page"
            hidden={view !== 'overview' && view !== 'mountsAndPorts'}
            aria-busy={detailBusy}
          >
            <ErrorNotice
              message={
                detailError &&
                completedAction?.container.id === selected.id &&
                completedAction.target.id === workspace &&
                completedAction.socket === socket
                  ? translate('docker:containerOperationCompletedButStateRefreshFailed') +
                    detailError
                  : detailError
              }
            />
            {detailBusy && !details && <p role="status">{translate('docker:loadingDetails')}</p>}
            {view === 'overview' && (
              <>
                <dl className="docker-properties">
                  <ContainerID key={selection} id={selected.id} />
                  <div>
                    <dt>{translate('docker:host')}</dt>
                    <dd>{target?.address}</dd>
                  </div>
                  <div>
                    <dt>{translate('docker:state')}</dt>
                    <dd>{selected.status}</dd>
                  </div>
                </dl>
                {details && (
                  <>
                    <dl className="docker-properties">
                      <div>
                        <dt>{translate('docker:health')}</dt>
                        <dd data-health={details.health}>
                          {details.health || translate('docker:noHealthCheckConfigured')}
                        </dd>
                      </div>
                      <div>
                        <dt>{translate('docker:restartCount')}</dt>
                        <dd>{details.restart_count}</dd>
                      </div>
                      <div>
                        <dt>{translate('docker:lastExitCode')}</dt>
                        <dd>{details.exit_code}</dd>
                      </div>
                      <div>
                        <dt>{translate('docker:oOMKilled')}</dt>
                        <dd>{translate(details.oom_killed ? 'docker:yes' : 'docker:no')}</dd>
                      </div>
                      {details.finished_at && !details.finished_at.startsWith('0001-') && (
                        <div>
                          <dt>{translate('docker:lastFinishedAt')}</dt>
                          <dd>{details.finished_at}</dd>
                        </div>
                      )}
                    </dl>
                    <ErrorNotice message={errorMessage(eventError(details))} />
                    {details.health_log && (
                      <details>
                        <summary>{translate('docker:recentHealthCheckOutput')}</summary>
                        <pre className="docker-health-log">{details.health_log}</pre>
                      </details>
                    )}
                  </>
                )}
                <ContainerResources
                  workspace={workspace}
                  socket={socket}
                  id={selected.id}
                  refresh={refresh}
                  active={active && live && view === 'overview' && selected.state === 'running'}
                />
              </>
            )}
            {view === 'mountsAndPorts' && (
              <>
                <h3>{translate('docker:mounts')}</h3>
                <table>
                  <thead>
                    <tr>
                      <th>{translate('docker:source')}</th>
                      <th>{translate('docker:containerPath')}</th>
                      <th>{translate('docker:type')}</th>
                      <th>{translate('docker:permissions')}</th>
                      <th>{translate('docker:actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {details?.mounts?.map((mount, index) => (
                      <tr key={index}>
                        <td className="file-path">{mount.source}</td>
                        <td className="file-path">{mount.destination}</td>
                        <td>{mount.type}</td>
                        <td>
                          {translate(mount.writable ? 'docker:readWrite' : 'docker:readOnly')}
                        </td>
                        <td>
                          {mount.source.startsWith('/') && (
                            <button
                              className="session-tool"
                              disabled={!live}
                              onClick={() => onDirectory(workspace, mount.source)}
                            >
                              {translate('docker:openDirectory')}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {details && !details.mounts?.length && (
                  <p className="session-status">{translate('docker:noMounts')}</p>
                )}
                <h3>{translate('docker:portMappings')}</h3>
                <table>
                  <thead>
                    <tr>
                      <th>{translate('docker:host')}</th>
                      <th>{translate('docker:containerPort')}</th>
                      <th>{translate('docker:protocol')}</th>
                      <th>{translate('docker:actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.ports?.map((port, index) => (
                      <tr key={index}>
                        <td>
                          {port.public_port
                            ? `${port.ip || '0.0.0.0'}:${port.public_port}`
                            : translate('docker:notPublished')}
                        </td>
                        <td>{port.private_port}</td>
                        <td>{port.type}</td>
                        <td>
                          {!!port.public_port && port.type === 'tcp' && (
                            <button
                              className="session-tool"
                              disabled={!live || forwarding}
                              onClick={() => void forward(port)}
                            >
                              {translate('docker:createLocalTunnel')}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!selected.ports?.length && (
                  <p className="session-status">{translate('docker:noPorts')}</p>
                )}
                <ErrorNotice message={tunnelError} />
                {tunnel?.selection === selection && (
                  <p className="file-path">
                    {translate('docker:listeningLocallyAt')}
                    {tunnel.address}
                  </p>
                )}
              </>
            )}
          </div>
        )}
        {source && (
          <ContainerLogs
            key={selection}
            source={source}
            active={active && view === 'logs'}
            live={live}
            hidden={view !== 'logs'}
          />
        )}
        {selected && view === 'terminal' && (
          <div className="docker-terminal-toolbar">
            <SelectControl
              aria-label={translate('docker:containerShell')}
              value={shell}
              onChange={(event) => setShell(event.target.value)}
              disabled={!!currentConsole}
            >
              <option value="/bin/sh">/bin/sh</option>
              <option value="/bin/bash">/bin/bash</option>
            </SelectControl>
            {currentConsole ? (
              <>
                <span className="session-status">
                  {currentConsole.target.address} / {currentConsole.name}
                </span>
                <Button size="sm" variant="light" onPress={() => void closeConsole(currentConsole)}>
                  {translate('docker:closeContainerTerminal')}
                </Button>
              </>
            ) : (
              <Button
                size="sm"
                variant="light"
                isDisabled={!live || selected.state !== 'running' || !!opening}
                isLoading={opening === selection}
                onPress={() => void openConsole()}
              >
                {translate('docker:openTerminal')}
              </Button>
            )}
          </div>
        )}
        {consoles.map((item) => (
          <div
            key={item.id}
            hidden={view !== 'terminal' || currentConsole?.id !== item.id}
            className="docker-terminal"
          >
            <TerminalView
              container
              id={item.id}
              workspace={item.target.id}
              visible={active && view === 'terminal' && currentConsole?.id === item.id}
              fontSize={fontSize}
              onSnippets={() => {}}
            />
          </div>
        ))}
      </section>
    </>
  );
}
