import type useWorkbenchState from './useWorkbenchState';
import type useLocalShells from './useLocalShells';
import type useWorkspaceLifecycle from './useWorkspaceLifecycle';
import type useWorkspaceConnections from './useWorkspaceConnections';

import { eventError, errorMessage } from '../lib/errors.ts';
import { connectionStateLabel } from '../i18n/connectionState';
import { t as translate } from '../i18n/index.ts';
import {
  Monitor,
  PanelLeft,
  PanelBottom,
  PanelRight,
  Scan,
  LockKeyhole,
  ChevronsLeftRight,
} from 'lucide-react';
import CommandCenter, { useLocationHistory } from '../components/layout/CommandCenter';
import Tooltip from '../components/Tooltip';
import Workbench from '../components/layout/Workbench';
import WorkspaceTabs from '../components/layout/WorkspaceTabs';
import Icon from '../components/Icon';
import { shortcutLabel } from '../lib/shortcuts';

export default function WorkbenchFrame({
  state,
  shells,
  lifecycle,
  connections,
  children,
}: {
  children: React.ReactNode;
  state: ReturnType<typeof useWorkbenchState>;
  shells: ReturnType<typeof useLocalShells>;
  lifecycle: ReturnType<typeof useWorkspaceLifecycle>;
  connections: ReturnType<typeof useWorkspaceConnections>;
}) {
  const {
    workspaces,
    setWorkspaces,
    active,
    catalog,
    appLock,
    updates,
    preferences,
    portableError,
    setDismissedPortable,
    settings,
    setSettings,
    setSettingsSection,
    transfersOpen,
    setTransfersOpen,
    transfers,
    setPalette,
    setPaletteScope,
    setPaletteQuery,
    shortcuts,
    current,
    sshTarget,
    localLabels,
    recovery,
    select,
    moveWorkspace,
  } = state;
  const { localLauncher } = shells;
  const { closeWorkspace } = lifecycle;
  const { openDialog } = connections;
  const locations = new Map<string, () => void>([
    ['', () => select('')],
    ['settings', () => setSettings(true)],
  ]);
  let location = active;
  let documentName = '';
  for (const workspace of workspaces) {
    const { id, tabs, ssh } = workspace;
    const ids = tabs ? [...tabs.terminals, ...tabs.files] : [];
    if (!ids.length || !tabs || !tabs.active) locations.set(id, () => select(id));
    if (!tabs) continue;
    for (const tab of ids) {
      const key = JSON.stringify([id, tab]);
      if (id === active && tab === tabs.active) {
        location = key;
        if (tabs.files.includes(tab)) documentName = tab.slice(tab.lastIndexOf('/') + 1);
      }
      locations.set(key, () => {
        if (workspace.docker?.open && workspace.sessionID)
          state.setDockerOpen(workspace.sessionID, false);
        select(id);
        state.tabsChanged(id, tab, tabs.files, tabs.terminals);
        ssh?.current?.activateTab(tab);
      });
    }
  }
  const history = useLocationHistory(
    settings ? 'settings' : location,
    [...locations.keys()],
    (key) => locations.get(key)?.(),
  );
  const title = settings
    ? translate('common:settings')
    : [
        documentName,
        localLabels.get(active) || current?.name || translate('common:connectionCenter'),
      ]
        .filter(Boolean)
        .join(' — ');
  const toggleSidebar = () => {
    if (state.sidebarVisible) state.closeSidebar();
    else if (current?.ssh?.current && !current.docker?.open && !settings)
      current.ssh.current.toggleFiles();
    else if (current && !current.rdp && !settings) state.setSidebarOpen(true);
    else select('');
  };
  const tools = (
    <>
      {current && !settings && !current.rdp && (
        <Tooltip content={translate('common:toggleSidebar')}>
          <button
            className="icon-button"
            aria-label={translate('common:toggleSidebar')}
            onClick={toggleSidebar}
          >
            <PanelLeft size={16} />
          </button>
        </Tooltip>
      )}
      {current?.ssh && current.sessionID && !current.docker?.open && !settings && (
        <>
          <Tooltip content={translate('files:focusMode')}>
            <button
              className="icon-button"
              aria-label={translate('files:focusMode')}
              onClick={() => current.ssh?.current?.toggleFocus()}
            >
              <Scan size={16} />
            </button>
          </Tooltip>
          <Tooltip content={translate('common:bottomTerminal')}>
            <button
              className="icon-button"
              aria-label={translate('common:bottomTerminal')}
              onClick={() => current.ssh?.current?.toggleBottomTerminal()}
            >
              <PanelBottom size={16} />
            </button>
          </Tooltip>
          <Tooltip content={translate('common:toggleMonitoringPanel')}>
            <button
              className="icon-button"
              aria-label={translate('common:toggleMonitoringPanel')}
              onClick={() => current.ssh?.current?.toggleMonitor()}
            >
              <PanelRight size={16} />
            </button>
          </Tooltip>
        </>
      )}
      {appLock.status?.available && (
        <button
          className="icon-button"
          title={translate('common:lock')}
          aria-label={translate('common:lock')}
          onClick={() => void appLock.lock()}
        >
          <LockKeyhole size={16} />
        </button>
      )}
    </>
  );
  const settingsButton = (
    <Tooltip
      content={
        updates.status?.version
          ? translate('common:settingsUpdateAvailable')
          : translate('common:settings')
      }
    >
      <button
        className="icon-button relative"
        aria-label={
          updates.status?.version
            ? translate('common:settingsUpdateAvailable2')
            : translate('common:settings')
        }
        aria-pressed={settings}
        onClick={() => {
          if (updates.status?.version) setSettingsSection('about');
          setSettings(!settings);
        }}
      >
        <Icon name="settings" />
        {updates.status?.version && <span className="update-indicator" aria-hidden="true" />}
      </button>
    </Tooltip>
  );
  return (
    <>
      <Workbench
        sidebarWidth={state.sidebarVisible ? state.sidebarWidth : undefined}
        commandCenter={
          <CommandCenter
            {...history}
            title={title}
            shortcut={shortcutLabel(shortcuts.quickOpen)}
            onOpen={() => {
              setPaletteScope('all');
              setPaletteQuery('');
              setPalette(true);
            }}
          />
        }
        navigation={
          <>
            <Tooltip content={translate('common:connectionCenter')}>
              <button
                type="button"
                className="icon-button catalog-toggle"
                aria-label={translate('common:connectionCenter')}
                aria-pressed={state.sidebarVisible || (!active && !settings)}
                onClick={() => {
                  if (settings || !current || current.rdp) {
                    select('');
                    return;
                  }
                  if (state.sidebarVisible) state.closeSidebar();
                  else state.setSidebarOpen(true);
                }}
              >
                <Monitor size={16} />
              </button>
            </Tooltip>
            {(!current?.ssh || !current.sessionID || current.docker?.open || settings) && (
              <>
                <Tooltip content={translate('common:quickOpen')} placement="right">
                  <button
                    className="icon-button"
                    aria-label={translate('common:quickOpen')}
                    onClick={() => {
                      setPaletteScope('all');
                      setPaletteQuery('');
                      setPalette(true);
                    }}
                  >
                    <Icon name="search" />
                  </button>
                </Tooltip>
                {!settings && (
                  <Tooltip content={translate('common:viewTransfers')} placement="right">
                    <button
                      className="icon-button"
                      aria-label={translate('common:viewTransfers')}
                      aria-pressed={transfersOpen}
                      onClick={() => setTransfersOpen(!transfersOpen)}
                    >
                      <Icon name="transfer" />
                    </button>
                  </Tooltip>
                )}
              </>
            )}
          </>
        }
        settingsAction={settingsButton}
        tabs={
          <WorkspaceTabs
            items={[
              ...workspaces.map((workspace) => ({
                ...workspace,
                name: localLabels.get(workspace.id) || workspace.name,
                detail: workspace.local
                  ? `${workspace.local.shell} · ${workspace.local.directory}`
                  : undefined,
                environment: preferences[workspace.connectionID]?.environment,
              })),
            ]}
            active={active}
            onSelect={select}
            onClose={closeWorkspace}
            onSearch={() => {
              setPaletteScope('workspace');
              setPalette(true);
            }}
            onNew={() => openDialog(false)}
            newAction={localLauncher(true)}
            onMove={moveWorkspace}
            onRename={(id, name) =>
              setWorkspaces((prev) =>
                prev.map((w) =>
                  w.id === id
                    ? { ...w, name, local: w.local ? { ...w.local, renamed: true } : undefined }
                    : w,
                ),
              )
            }
          />
        }
        tools={tools}
        settings={settings}
        status={
          <>
            {sshTarget && (
              <>
                <Tooltip content={sshTarget}>
                  <span className="session-target">
                    <ChevronsLeftRight size={15} />
                    {sshTarget}
                  </span>
                </Tooltip>
                <span
                  className="workbench-connection"
                  data-connected={current?.state === 'connected'}
                >
                  {connectionStateLabel(current?.state || 'connecting')}
                </span>
              </>
            )}
            {catalog?.session_only ? (
              <span>{translate('common:sessionStorage')}</span>
            ) : (
              !sshTarget && <span>{translate('common:localWorkbench')}</span>
            )}
            {current && !settings && preferences[current.connectionID]?.environment && (
              <span
                className={`connection-environment ${preferences[current.connectionID]?.environment}`}
              >
                {preferences[current.connectionID]?.environment === 'production'
                  ? translate('common:production')
                  : preferences[current.connectionID]?.environment === 'staging'
                    ? translate('common:staging')
                    : translate('common:development')}
              </span>
            )}
            {current?.connectionID && !settings && (
              <span ref={state.setLatencyHost} className="status-latency" />
            )}
            <div className="status-spacer" />
            {errorMessage(eventError(recovery)) && (
              <button
                className="error"
                onClick={() => {
                  setSettingsSection('recovery');
                  setSettings(true);
                }}
              >
                {translate('common:couldNotSaveLocalDrafts')}
              </button>
            )}
            {portableError && (
              <button className="error" onClick={() => setDismissedPortable(0)}>
                {translate('common:interfaceSettingsNotSaved')}
              </button>
            )}
            <Tooltip content={translate('files:transferTasks')}>
              <button
                className="session-tool"
                aria-expanded={transfersOpen}
                onClick={() => setTransfersOpen(!transfersOpen)}
              >
                <Icon name="transfer" width="15" />
                <span className="sr-only">{translate('files:transferTasks')}</span>
                {transfers.summary}
              </button>
            </Tooltip>
          </>
        }
      >
        {children}
      </Workbench>
    </>
  );
}
