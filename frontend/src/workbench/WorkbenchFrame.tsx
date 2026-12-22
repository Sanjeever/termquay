import type useWorkbenchState from './useWorkbenchState';
import type useLocalShells from './useLocalShells';
import type useWorkspaceLifecycle from './useWorkspaceLifecycle';
import type useWorkspaceConnections from './useWorkspaceConnections';

import { eventError, errorMessage } from '../lib/errors.ts';
import { connectionStateLabel } from '../i18n/connectionState';
import { t as translate } from '../i18n/index.ts';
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
  const tools = (
    <>
      {appLock.status?.available && (
        <button className="session-tool" onClick={() => void appLock.lock()}>
          {translate('common:lock')}
        </button>
      )}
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
            <button
              className="session-tool"
              aria-expanded={transfersOpen}
              onClick={() => setTransfersOpen(!transfersOpen)}
            >
              <Icon name="transfer" width="14" /> {translate('files:transferTasks')}{' '}
              {transfers.summary}
            </button>
          </>
        }
      >
        {children}
      </Workbench>
    </>
  );
}
