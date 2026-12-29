import { AttachmentContext } from '../features/ai/AttachContext';
import { rememberPlatform } from '../features/connections/PlatformIcon';
import type useWorkbenchState from './useWorkbenchState';
import type useWorkspaceServices from './useWorkspaceServices';
import type useLocalShells from './useLocalShells';
import type useWorkspaceLifecycle from './useWorkspaceLifecycle';
import type useWorkspaceConnections from './useWorkspaceConnections';
import type workbenchFeedback from './workbenchFeedback';
import { loadSSHWorkspace, loadLocalTerminalWorkspace, loadRDPView } from './workspaceModules';

import { eventError, errorMessage } from '../lib/errors.ts';
import { t as translate } from '../i18n/index.ts';
import { lazy, Suspense } from 'react';
import { Button } from '../components/ui';
const RDPView = lazy(loadRDPView);
const DockerWorkspace = lazy(() => import('../features/docker/DockerWorkspace'));
const SSHWorkspace = lazy(loadSSHWorkspace);
const LocalTerminalWorkspace = lazy(loadLocalTerminalWorkspace);
export default function WorkspaceSessions({
  serviceActions,
  state,
  shells,
  lifecycle,
  connections,
  feedback,
}: {
  serviceActions: ReturnType<typeof useWorkspaceServices>;
  state: ReturnType<typeof useWorkbenchState>;
  shells: ReturnType<typeof useLocalShells>;
  lifecycle: ReturnType<typeof useWorkspaceLifecycle>;
  connections: ReturnType<typeof useWorkspaceConnections>;
  feedback: ReturnType<typeof workbenchFeedback>;
}) {
  const {
    workspaces,
    setWorkspaces,
    active,
    aiActivity,
    preferences,
    setDialog,
    settings,
    fontSize,
    setPalette,
    setPaletteScope,
    setPaletteQuery,
    setPaletteDraftTarget,
    shortcuts,
    select,
    openAISettings,
    workspaceState,
    workspaceAttention,
  } = state;
  const { localShells, localTerminalSelected } = shells;
  const { notifyLocalState, remove, saveRDPResolution, attempt } = lifecycle;
  const { editRDP, retryRDP, reconnectSSH, canAutomaticallyReconnectSSH, automaticReconnectSSH } =
    connections;
  const { transferPanel, showCatalogAttempt, attemptWorkspace, attemptFeedback } = feedback;

  return (
    <>
      {workspaces.map((w) => (
        <div className="workspace" hidden={settings || active !== w.id} key={w.id}>
          {attemptWorkspace === w.id && attemptFeedback && (
            <div className="workspace-attempt">{attemptFeedback}</div>
          )}
          <Suspense
            fallback={
              <div className="view-loading" role="status">
                {translate('common:loadingWorkspace')}
              </div>
            }
          >
            {w.rdp ? (
              <RDPView
                target={`${w.rdp.connection.username}@${w.rdp.connection.host}:${w.rdp.connection.port}`}
                environment={preferences[w.connectionID]?.environment || ''}
                grant={w.rdp.grant}
                failure={errorMessage(eventError(w.rdp))}
                busy={attempt.busy}
                pending={attempt.busy && attempt.workspaceID === w.id}
                options={w.rdp.options}
                onResolution={(value) => saveRDPResolution(w.connectionID, value)}
                onRetry={() => retryRDP(w)}
                onEdit={() => editRDP(w)}
                ref={w.view}
                visible={!settings && !state.appLock.status?.locked && active === w.id}
                onState={(state) => workspaceState(w.id, state)}
              />
            ) : w.local && w.sessionID ? (
              <LocalTerminalWorkspace
                id={w.id}
                initial={{
                  id: w.sessionID,
                  shell: w.local.shell,
                  kind: w.local.kind,
                  directory: w.local.directory,
                  hostname: w.local.hostname,
                }}
                shells={localShells}
                ref={w.local.terminal}
                visible={!settings && active === w.id}
                fontSize={fontSize}
                onSelected={(session) => localTerminalSelected(w.id, session)}
                onAttention={(value) => workspaceAttention(w.id, value)}
                onActivate={() => select(w.id)}
                onSnippets={() => {
                  setPaletteScope('command');
                  setPaletteQuery(translate('common:insertSnippet2'));
                  setPalette(true);
                }}
                onEmpty={() => remove(w.id)}
                onStateChange={() =>
                  workspaceState(w.id, w.local?.terminal.current?.ended() ? 'exited' : 'running')
                }
              />
            ) : w.sessionID ? (
              <>
                <div
                  style={{
                    display:
                      w.docker?.session === w.sessionID && w.docker.open ? 'none' : 'contents',
                  }}
                >
                  <SSHWorkspace
                    resources={{
                      socket: preferences[w.connectionID]?.docker_socket,
                      openContainer: (id) => state.setDockerOpen(w.sessionID!, true, id),
                      services: serviceActions.services.filter(
                        (entry) => entry.connection_id === w.connectionID,
                      ),
                      openService: (entry) => serviceActions.openService(entry, w.sessionID),
                      manageServices: () => serviceActions.setServicesOpen(true),
                      serviceError: serviceActions.serviceError,
                    }}
                    onEnvironment={(environment) => {
                      const session = w.sessionID!;
                      setWorkspaces((items) =>
                        items.map((item) =>
                          item.sessionID === session
                            ? { ...item, remote: { session, environment } }
                            : item,
                        ),
                      );
                      if (w.connection && w.connectionID)
                        rememberPlatform(w.connection, environment);
                    }}
                    onTabsChange={state.tabsChanged}
                    onPanelsChange={state.panelsChanged}
                    connectionHost={state.setConnectionHost}
                    aiState={aiActivity.sessions?.[w.sessionID]}
                    onAISettings={openAISettings}
                    snippetActions={{
                      items: state.snippets,
                      error: state.snippetError,
                      manage: () => {
                        state.setSettingsSection('snippets');
                        state.setSettings(true);
                      },
                      insert: (id, terminal) => {
                        const snippet = state.snippets.find((item) => item.id === id);
                        if (
                          snippet &&
                          terminal &&
                          active === w.id &&
                          w.ssh?.current?.insertionTarget() === terminal
                        )
                          state.setSnippetInsert({ snippet, workspace: w.id, terminal });
                      },
                    }}
                    onSnippets={(terminal) => {
                      setPaletteDraftTarget(terminal ? { workspace: w.id, terminal } : undefined);
                      setPaletteScope('command');
                      setPaletteQuery(translate('common:insertSnippet2'));
                      setPalette(true);
                    }}
                    id={w.id}
                    sessionID={w.sessionID}
                    initialLayout={w.restore}
                    connectionID={w.connectionID}
                    target={`${w.connection?.username}@${w.connection?.host}:${w.connection?.port}`}
                    state={w.state || 'connecting'}
                    shortcuts={shortcuts}
                    ref={w.ssh}
                    fontSize={fontSize}
                    busy={attempt.busy}
                    onAttention={(value) => workspaceAttention(w.id, value)}
                    onActivate={() => select(w.id)}
                    onStateChange={() => notifyLocalState()}
                    onReconnect={() => reconnectSSH(w)}
                    onAutomaticReconnect={() => automaticReconnectSSH(w)}
                    automaticReconnect={canAutomaticallyReconnectSSH(w)}
                    onCancelReconnect={() => attempt.cancelWorkspace(w.id)}
                    visible={
                      !settings &&
                      active === w.id &&
                      !(w.docker?.session === w.sessionID && w.docker.open)
                    }
                    onDirtyChange={(dirty) =>
                      setWorkspaces((prev) =>
                        prev.map((item) => (item.id === w.id ? { ...item, dirty } : item)),
                      )
                    }
                    onState={(state) => workspaceState(w.id, state)}
                  />
                </div>
                {w.docker?.session === w.sessionID && (
                  <div hidden={!w.docker.open} className="workspace">
                    <Suspense
                      fallback={<div role="status">{translate('common:loadingDocker')}</div>}
                    >
                      <AttachmentContext.Provider
                        value={
                          w.state === 'connected'
                            ? {
                                workspace: w.sessionID,
                                attach: (reference) => {
                                  if (reference.workspace !== w.sessionID || !w.ssh?.current)
                                    return;
                                  state.setDockerOpen(w.sessionID, false);
                                  w.ssh.current.attach(reference);
                                },
                              }
                            : null
                        }
                      >
                        <DockerWorkspace
                          reveal={w.docker.container}
                          key={w.sessionID}
                          open={
                            w.docker.open &&
                            active === w.id &&
                            !settings &&
                            !state.appLock.status?.locked
                          }
                          onBack={() => state.setDockerOpen(w.sessionID!, false)}
                          live={w.state === 'connected'}
                          initialTarget={{
                            id: w.sessionID,
                            name: w.name,
                            address: `${w.connection?.username}@${w.connection?.host}:${w.connection?.port}`,
                            connectionID: state.catalog?.connections.some(
                              (item) => item.id === w.connectionID,
                            )
                              ? w.connectionID
                              : undefined,
                            socket: preferences[w.connectionID]?.docker_socket,
                          }}
                          fontSize={fontSize}
                          onDirectory={(session, path) => {
                            state.setDockerOpen(session, false);
                            w.ssh?.current?.locateDirectory(path);
                          }}
                          onSocketSaved={(id, socket) =>
                            state.setPreferences((previous) => ({
                              ...previous,
                              [id]: {
                                favorite: false,
                                environment: '',
                                ...previous[id],
                                docker_socket: socket,
                              },
                            }))
                          }
                          onError={state.setPreferenceError}
                        />
                      </AttachmentContext.Provider>
                    </Suspense>
                  </div>
                )}
              </>
            ) : (
              <div className="restored-workspace">
                <h2>{translate('common:notYetConnected')}</h2>
                <p>
                  {w.connection?.username}@{w.connection?.host}:{w.connection?.port}
                </p>
                <div className="button-row">
                  <Button
                    size="sm"
                    color="primary"
                    isDisabled={attempt.busy}
                    onPress={() => reconnectSSH(w)}
                  >
                    {translate('common:connect')}
                  </Button>
                  <Button
                    size="sm"
                    variant="light"
                    isDisabled={attempt.busy}
                    onPress={() => {
                      if (w.connection)
                        setDialog({
                          connection: { ...w.connection, id: '', credential_id: '' },
                          temporary: true,
                          workspaceID: w.id,
                        });
                    }}
                  >
                    {translate('common:reenterConnection')}
                  </Button>
                </div>
                <ul>
                  {(w.restore?.tabs || [])
                    .filter((t) => t.kind === 'file')
                    .map((t) => (
                      <li className="file-path" key={t.path}>
                        {t.path}
                      </li>
                    ))}
                </ul>
              </div>
            )}
          </Suspense>
        </div>
      ))}
      {!showCatalogAttempt && !attemptWorkspace && attemptFeedback && (
        <div className="workspace-attempt">{attemptFeedback}</div>
      )}
      {transferPanel}
    </>
  );
}
