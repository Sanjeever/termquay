import type useWorkbenchState from './useWorkbenchState';
import type useLocalShells from './useLocalShells';
import type useWorkspaceLifecycle from './useWorkspaceLifecycle';
import type useWorkbenchPreferences from './useWorkbenchPreferences';
import type useWorkspaceConnections from './useWorkspaceConnections';
import type workbenchFeedback from './workbenchFeedback';
import { filesTabID } from './workspaceModules';

import { eventError, errorMessage } from '../lib/errors.ts';
import { t as translate } from '../i18n/index.ts';
import { lazy, Suspense } from 'react';
import ConnectionCenter from '../features/connections/ConnectionCenter';
import Icon from '../components/Icon';
import ErrorNotice from '../components/ErrorNotice';
const SettingsView = lazy(() => import('../features/settings/SettingsView'));
const TransferBrowser = lazy(() => import('../features/files/TransferBrowser'));
const CommandTasksWorkspace = lazy(() => import('../features/terminal/CommandTasksWorkspace'));
const AgentWorkspace = lazy(() => import('../features/ai/AgentWorkspace'));
const LogWorkspace = lazy(() => import('../features/logs/LogWorkspace'));
const DockerWorkspace = lazy(() => import('../features/docker/DockerWorkspace'));
const StorageAccess = lazy(() => import('../features/settings/StorageAccess'));
export default function WorkbenchPages({
  state,
  shells,
  lifecycle,
  settingsData,
  connections,
  feedback,
}: {
  state: ReturnType<typeof useWorkbenchState>;
  shells: ReturnType<typeof useLocalShells>;
  lifecycle: ReturnType<typeof useWorkspaceLifecycle>;
  settingsData: ReturnType<typeof useWorkbenchPreferences>;
  connections: ReturnType<typeof useWorkspaceConnections>;
  feedback: ReturnType<typeof workbenchFeedback>;
}) {
  const {
    demoScene,
    workspaces,
    active,
    catalog,
    appLock,
    aiActivity,
    storageError,
    catalogLoading,
    automaticBackup,
    updates,
    preferences,
    setPreferences,
    preferenceError,
    setPreferenceError,
    preferenceLoadError,
    portableError,
    portableFailure,
    dismissedPortable,
    setDismissedPortable,
    systemRDP,
    settings,
    setSettings,
    settingsSection,
    setSettingsSection,
    filesTransfersOpen,
    setFilesTransfersOpen,
    setTransferReveal,
    transfers,
    fontSize,
    setFontSize,
    snippets,
    snippetError,
    setFileCompareOpen,
    filesTab,
    filesInitial,
    filesRequest,
    filesOpen,
    agentTab,
    agentOpen,
    logsTab,
    logsOpen,
    logsInitial,
    logsRequest,
    commandTasksOpen,
    commandTasksRequest,
    commandTasksCreated,
    commandRuns,
    dockerTab,
    dockerOpen,
    dockerResource,
    setPlaybookConnection,
    shortcuts,
    shortcutError,
    connectionSessions,
    recovery,
    select,
    openAISettings,
    openLogs,
  } = state;
  const { openingLocal, localLauncher } = shells;
  const { workbenchClose, closeWorkspace, attempt } = lifecycle;
  const { reload, showDemo, saveShortcuts, savePortable } = settingsData;
  const { openDialog, openSaved, taskTargets, openConnectionTasks, connectTaskTargets } =
    connections;
  const { transferPanel, showCatalogAttempt, attemptFeedback } = feedback;

  return (
    <>
      {storageError && !catalog && (
        <Suspense
          fallback={<div role="status">{translate('common:readingStorageProtection')}</div>}
        >
          <StorageAccess
            error={storageError}
            onOpened={async () => {
              await reload();
              await recovery.refresh();
            }}
          />
        </Suspense>
      )}
      {storageError && catalog && <ErrorNotice message={storageError} />}
      {settings && (
        <Suspense
          fallback={
            <div className="view-loading" role="status">
              {translate('common:loadingSettings')}
            </div>
          }
        >
          <SettingsView
            section={settingsSection}
            onSectionChange={setSettingsSection}
            recovery={recovery}
            fontSize={fontSize}
            onFontSize={setFontSize}
            onRestore={() => void reload()}
            onClose={() => setSettings(false)}
            shortcuts={shortcuts}
            onShortcuts={saveShortcuts}
            shortcutError={shortcutError}
            automaticBackup={automaticBackup}
            updates={updates}
            onRestart={workbenchClose.restart}
            activeWorkspaces={workspaces.length}
            activeTransfers={
              transfers.items.filter((item) => ['queued', 'running'].includes(item.state)).length
            }
            onDemo={() => showDemo()}
            demoDisabled={attempt.busy || openingLocal}
            connections={catalog?.connections || []}
            onEditConnection={(id) => {
              const connection = catalog?.connections.find((item) => item.id === id);
              if (connection) openDialog(false, connection);
            }}
          />
        </Suspense>
      )}
      {filesTab && (
        <div className="workspace file-tool-workspace" hidden={!filesOpen}>
          <Suspense
            fallback={
              <div className="view-loading" role="status">
                {translate('common:loadingTransfers')}
              </div>
            }
          >
            <TransferBrowser
              embedded
              visible={filesOpen}
              targets={workspaces
                .filter((w) => w.ssh && w.sessionID && w.state === 'connected')
                .map((w) => ({ id: w.sessionID!, name: w.name }))}
              initial={filesInitial}
              request={filesRequest}
              onTransfer={(item) => {
                transfers.accept([item]);
                setTransferReveal(item.id);
                setFilesTransfersOpen(true);
              }}
              onCompare={() => setFileCompareOpen(true)}
              onClose={() => closeWorkspace(filesTabID)}
            />
          </Suspense>
          <button
            className="file-tool-tasks-toggle"
            hidden={filesTransfersOpen}
            aria-expanded={filesTransfersOpen}
            onClick={() => setFilesTransfersOpen(!filesTransfersOpen)}
          >
            <Icon name="transfer" width="14" />
            {translate('files:transferTasks')}
            <span>{transfers.summary}</span>
          </button>
          {filesOpen && transferPanel}
        </div>
      )}
      {dockerTab && (
        <div className="workspace" hidden={!dockerOpen}>
          <Suspense
            fallback={
              dockerOpen ? (
                <div className="view-loading" role="status">
                  {translate('common:loadingDocker')}
                </div>
              ) : null
            }
          >
            <DockerWorkspace
              open={dockerOpen}
              targets={workspaces
                .filter((w) => w.ssh && w.sessionID && w.state === 'connected')
                .map((w) => ({
                  id: w.sessionID!,
                  name: w.name,
                  address: `${w.connection?.username}@${w.connection?.host}:${w.connection?.port}`,
                  connectionID: catalog?.connections.some((item) => item.id === w.connectionID)
                    ? w.connectionID
                    : undefined,
                  socket: preferences[w.connectionID]?.docker_socket,
                }))}
              request={dockerResource}
              fontSize={fontSize}
              onDirectory={(session, path) => {
                const target = workspaces.find((value) => value.sessionID === session);
                if (target) {
                  select(target.id);
                  target.ssh?.current?.locateDirectory(path);
                }
              }}
              onSocketSaved={(id, socket) =>
                setPreferences((previous) => ({
                  ...previous,
                  [id]: {
                    favorite: false,
                    environment: '',
                    ...previous[id],
                    docker_socket: socket,
                  },
                }))
              }
              onLogs={openLogs}
              onError={setPreferenceError}
            />
          </Suspense>
        </div>
      )}
      <ErrorNotice
        message={preferenceError}
        onDismiss={() => setPreferenceError('')}
        className="connection-feedback"
      />
      <ErrorNotice message={errorMessage(eventError(appLock))} className="connection-feedback" />
      <ErrorNotice message={preferenceLoadError} className="connection-feedback">
        <button className="session-tool" onClick={() => void reload()}>
          {translate('common:reloadConnectionPreferences')}
        </button>
      </ErrorNotice>
      {portableError && portableFailure !== dismissedPortable && (
        <ErrorNotice
          message={translate('common:interfaceSettingsNotSaved2', { value1: portableError })}
          onDismiss={() => setDismissedPortable(portableFailure)}
          className="connection-feedback"
        >
          <button className="session-tool" onClick={() => void savePortable()}>
            {translate('common:retrySaving')}
          </button>
        </ErrorNotice>
      )}
      {automaticBackup.bannerVisible && !settings && (
        <ErrorNotice
          message={translate('common:backupFailed')}
          onDismiss={automaticBackup.dismiss}
          className="connection-feedback"
        >
          <button
            className="session-tool"
            onClick={() => {
              setSettingsSection('backup');
              setSettings(true);
            }}
          >
            {translate('common:viewDetails')}
          </button>
        </ErrorNotice>
      )}
      <div className="connection-center-page" hidden={settings || active !== ''}>
        <ConnectionCenter
          connections={catalog?.connections || []}
          groups={catalog?.groups || []}
          preferences={preferences}
          sessions={connectionSessions}
          onOpen={openSaved}
          onEdit={(c) => openDialog(false, c)}
          onNew={openDialog}
          onReload={() => void reload()}
          onPlaybook={setPlaybookConnection}
          onMultiHost={openConnectionTasks}
          busy={attempt.busy || openingLocal}
          loading={catalogLoading}
          loadError={storageError}
          systemRDP={systemRDP}
          localTerminalAction={localLauncher()}
          active={!demoScene && !settings && active === ''}
          attempt={
            showCatalogAttempt && attemptFeedback
              ? { connectionID: attempt.connectionID, content: attemptFeedback }
              : undefined
          }
        />
      </div>
      {agentTab && (
        <div className="workspace" hidden={!agentOpen}>
          <Suspense fallback={null}>
            <AgentWorkspace
              sessions={aiActivity.sessions}
              onSession={(id) => {
                const target = workspaces.find((w) => w.sessionID === id && w.ssh);
                if (target) {
                  select(target.id);
                  target.ssh?.current?.showAI();
                }
              }}
              onSettings={openAISettings}
              visible={agentOpen}
              targets={taskTargets.filter((t) => !t.disconnected)}
            />
          </Suspense>
        </div>
      )}
      {commandTasksCreated && (
        <div className="workspace" hidden={!commandTasksOpen}>
          <Suspense
            fallback={
              commandTasksOpen ? (
                <div className="view-loading" role="status">
                  {translate('common:loadingMultiHostOperations')}
                </div>
              ) : null
            }
          >
            <CommandTasksWorkspace
              request={commandTasksRequest}
              open={commandTasksOpen}
              runs={commandRuns.items}
              historyError={errorMessage(eventError(commandRuns))}
              onRefresh={commandRuns.refresh}
              onRun={commandRuns.update}
              groups={catalog?.groups}
              targets={taskTargets}
              snippets={snippets}
              snippetError={snippetError}
              onConnectTargets={connectTaskTargets}
              onNewConnection={() => openDialog(false)}
            />
          </Suspense>
        </div>
      )}
      {logsTab && (
        <div className="workspace" hidden={!logsOpen}>
          <Suspense
            fallback={
              logsOpen ? (
                <div className="view-loading" role="status">
                  {translate('common:loadingLogWorkspace')}
                </div>
              ) : null
            }
          >
            <LogWorkspace
              open={logsOpen}
              initial={logsInitial}
              request={logsRequest}
              targets={workspaces
                .filter(
                  (workspace) =>
                    workspace.ssh && workspace.sessionID && workspace.state === 'connected',
                )
                .map((workspace) => ({
                  id: workspace.sessionID!,
                  name: workspace.name,
                  address: `${workspace.connection?.username}@${workspace.connection?.host}:${workspace.connection?.port}`,
                }))}
            />
          </Suspense>
        </div>
      )}
    </>
  );
}
