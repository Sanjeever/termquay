import type useWorkbenchState from './useWorkbenchState';
import type useLocalShells from './useLocalShells';
import type useWorkspaceLifecycle from './useWorkspaceLifecycle';
import type useWorkspaceConnections from './useWorkspaceConnections';
import {
  commandTasksTabID,
  agentTabID,
  logsTabID,
  dockerTabID,
  filesTabID,
} from './workspaceModules';

import { eventError, errorMessage } from '../lib/errors.ts';
import { connectionStateLabel } from '../i18n/connectionState';
import { t as translate } from '../i18n/index.ts';
import { DropdownTrigger, DropdownMenu, DropdownItem } from '../components/ui';
import { Dropdown } from '../components/Popover';
import Tooltip from '../components/Tooltip';
import TaskCenter from '../components/layout/TaskCenter';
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
    aiActivity,
    automaticBackup,
    updates,
    preferences,
    portableError,
    setDismissedPortable,
    settings,
    setSettings,
    setSettingsSection,
    transfersOpen,
    setTransfersOpen,
    filesTransfersOpen,
    setFilesTransfersOpen,
    transfers,
    setPalette,
    setPaletteScope,
    setPaletteQuery,
    filesTab,
    filesOpen,
    setRecordingOpen,
    commandTasksTab,
    agentTab,
    agentOpen,
    logsTab,
    commandRuns,
    dockerTab,
    setPlaybookConnection,
    shortcuts,
    current,
    sshTarget,
    localLabels,
    recovery,
    select,
    openCommandTasks,
    openAgent,
    openLogs,
    openDocker,
    openFileTransfers,
    moveWorkspace,
  } = state;
  const { openingLocal, localLauncher } = shells;
  const { manageWorkspaceSets, closeWorkspace, attempt } = lifecycle;
  const { openDialog } = connections;
  const tools = (
    <>
      {appLock.status?.available && (
        <button className="session-tool" onClick={() => void appLock.lock()}>
          {translate('common:lock')}
        </button>
      )}
      {current?.connectionID && (
        <Tooltip content={translate('common:connectionPlaybook')}>
          <button
            className="icon-button"
            aria-label={translate('common:connectionPlaybook')}
            onClick={() =>
              setPlaybookConnection(
                catalog?.connections.find((item) => item.id === current.connectionID),
              )
            }
          >
            <Icon name="files" />
          </button>
        </Tooltip>
      )}
      <Tooltip content={translate('common:namedWorkingSets')}>
        <button
          className="icon-button"
          aria-label={translate('common:namedWorkingSets')}
          disabled={attempt.busy || openingLocal || !catalog}
          onClick={manageWorkspaceSets}
        >
          <Icon name="workspaceSet" />
        </button>
      </Tooltip>
      <button
        className="session-tool"
        aria-pressed={agentOpen}
        onClick={openAgent}
        title={aiActivity.error || undefined}
      >
        <Icon name="sparkles" width="15" />
        {translate('ai:jobs')}
        {aiActivity.error
          ? ' !'
          : aiActivity.count > 0 && (
              <span role="status" className="ai-activity">
                {aiActivity.approvals
                  ? translate('ai:awaitingApproval') + ' ' + aiActivity.approvals
                  : aiActivity.answers
                    ? translate('ai:needsAction') + ' ' + aiActivity.answers
                    : translate('ai:activeCount', { count: aiActivity.count })}
              </span>
            )}
      </button>
      <Dropdown>
        <DropdownTrigger>
          <button className="session-tool" aria-label={translate('common:workbenchTools')}>
            {translate('common:tools')}
            <Icon name="chevron" width="11" style={{ transform: 'rotate(90deg)' }} />
          </button>
        </DropdownTrigger>
        <DropdownMenu
          aria-label={translate('common:workbenchTools')}
          onAction={(key) => {
            if (key === 'execute') openCommandTasks();
            else if (key === 'inspect') openCommandTasks('inspect');
            else if (key === 'history') openCommandTasks('history');
            else if (key === 'logs') openLogs();
            else if (key === 'docker') openDocker();
            else if (key === 'files') openFileTransfers();
            else if (key === 'recording') setRecordingOpen(true);
          }}
        >
          <DropdownItem key="execute">{translate('common:multiHostOperations')}</DropdownItem>
          <DropdownItem key="inspect">{translate('common:multiHostInspection')}</DropdownItem>
          <DropdownItem key="history">{translate('common:taskHistory')}</DropdownItem>
          <DropdownItem key="logs">{translate('common:multiSourceLogs')}</DropdownItem>
          <DropdownItem key="docker">Docker</DropdownItem>
          <DropdownItem key="files">{translate('files:fileTransfers')}</DropdownItem>
          <DropdownItem key="recording" showDivider>
            {translate('common:openTerminalRecording')}
          </DropdownItem>
        </DropdownMenu>
      </Dropdown>
      <Tooltip
        content={translate('common:commandSearch', { value1: shortcutLabel(shortcuts.palette) })}
      >
        <button
          className="icon-button"
          aria-label={translate('common:commandSearch2')}
          onClick={() => {
            setPaletteScope('all');
            setPaletteQuery('');
            setPalette(true);
          }}
        >
          <Icon name="search" />
        </button>
      </Tooltip>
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
    </>
  );
  return (
    <>
      <Workbench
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
              ...(commandTasksTab
                ? [
                    {
                      id: commandTasksTabID,
                      name: translate('common:multiHostOperations2'),
                      tool: true,
                    },
                  ]
                : []),
              ...(agentTab ? [{ id: agentTabID, name: translate('ai:jobs'), tool: true }] : []),
              ...(logsTab
                ? [{ id: logsTabID, name: translate('common:multiSourceLogs2'), tool: true }]
                : []),
              ...(dockerTab ? [{ id: dockerTabID, name: 'Docker', tool: true }] : []),
              ...(filesTab
                ? [{ id: filesTabID, name: translate('files:fileTransfers'), tool: true }]
                : []),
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
                  <span className="session-target">{sshTarget}</span>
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
            <TaskCenter
              transfers={transfers}
              runs={commandRuns}
              backup={automaticBackup}
              expanded={filesOpen ? filesTransfersOpen : transfersOpen}
              onTransfers={(open) => {
                if (filesOpen) setFilesTransfersOpen(open);
                else setTransfersOpen(open);
              }}
              onHistory={(run) => openCommandTasks('history', undefined, undefined, run)}
              onBackup={() => {
                setSettingsSection('backup');
                setSettings(true);
              }}
            />
          </>
        }
      >
        {children}
      </Workbench>
    </>
  );
}
