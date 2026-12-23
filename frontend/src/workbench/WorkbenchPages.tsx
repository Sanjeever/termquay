import type useWorkbenchState from './useWorkbenchState';
import type useLocalShells from './useLocalShells';
import type useWorkspaceLifecycle from './useWorkspaceLifecycle';
import type useWorkbenchPreferences from './useWorkbenchPreferences';
import type useWorkspaceConnections from './useWorkspaceConnections';
import type workbenchFeedback from './workbenchFeedback';

import { eventError, errorMessage } from '../lib/errors.ts';
import { t as translate } from '../i18n/index.ts';
import { lazy, Suspense } from 'react';
import ConnectionCenter from '../features/connections/ConnectionCenter';
import ErrorNotice from '../components/ErrorNotice';
const SettingsView = lazy(() => import('../features/settings/SettingsView'));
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
    workspaces,
    active,
    catalog,
    appLock,
    storageError,
    catalogLoading,
    automaticBackup,
    updates,
    preferences,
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
    transfers,
    fontSize,
    setFontSize,
    shortcuts,
    shortcutError,
    connectionSessions,
    recovery,
  } = state;
  const { openingLocal, localLauncher } = shells;
  const { workbenchClose, attempt } = lifecycle;
  const { reload, saveShortcuts, savePortable } = settingsData;
  const { openDialog, openSaved } = connections;
  const { showCatalogAttempt, attemptFeedback } = feedback;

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
            connections={catalog?.connections || []}
            onEditConnection={(id) => {
              const connection = catalog?.connections.find((item) => item.id === id);
              if (connection) openDialog(false, connection);
            }}
          />
        </Suspense>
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
      <div
        className={state.sidebarVisible ? 'sidebar-slot' : 'connection-center-page'}
        hidden={settings || !!state.connectionHost || (!!active && !state.sidebarVisible)}
      >
        <ConnectionCenter
          groupsVisible={state.groupsVisible}
          currentID={!settings && !appLock.status?.locked ? state.current?.connectionID : undefined}
          latencyHost={state.latencyHost}
          sidebar={
            state.sidebarVisible
              ? {
                  current: state.current?.connectionID || '',
                  host: state.connectionHost,
                  width: state.sidebarWidth,
                  onWidth: state.resizeSidebar,
                  onManage: () => state.select(''),
                  onClose: state.closeSidebar,
                }
              : undefined
          }
          connections={catalog?.connections || []}
          groups={catalog?.groups || []}
          preferences={preferences}
          sessions={connectionSessions}
          onOpen={openSaved}
          onEdit={(c) => openDialog(false, c)}
          onNew={openDialog}
          onReload={() => void reload()}
          busy={attempt.busy || openingLocal}
          loading={catalogLoading}
          loadError={storageError}
          systemRDP={systemRDP}
          localTerminalAction={localLauncher()}
          active={!appLock.status?.locked && !settings && (!active || state.sidebarVisible)}
          attempt={
            showCatalogAttempt && attemptFeedback
              ? { connectionID: attempt.connectionID, content: attemptFeedback }
              : undefined
          }
        />
      </div>
    </>
  );
}
