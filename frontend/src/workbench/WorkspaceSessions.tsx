import type useWorkbenchState from './useWorkbenchState';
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
const SSHWorkspace = lazy(loadSSHWorkspace);
const LocalTerminalWorkspace = lazy(loadLocalTerminalWorkspace);
export default function WorkspaceSessions({
  state,
  shells,
  lifecycle,
  connections,
  feedback,
}: {
  state: ReturnType<typeof useWorkbenchState>;
  shells: ReturnType<typeof useLocalShells>;
  lifecycle: ReturnType<typeof useWorkspaceLifecycle>;
  connections: ReturnType<typeof useWorkspaceConnections>;
  feedback: ReturnType<typeof workbenchFeedback>;
}) {
  const {
    demoScene,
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
    filesOpen,
    shortcuts,
    select,
    openAISettings,
    openDocker,
    openFileTransfers,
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
                visible={!demoScene && !settings && active === w.id}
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
                visible={!demoScene && !settings && active === w.id}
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
              <SSHWorkspace
                aiState={aiActivity.sessions?.[w.sessionID]}
                onAISettings={openAISettings}
                onDocker={() => openDocker(w.sessionID)}
                onTransfers={(directory, selected) =>
                  openFileTransfers(w.sessionID, directory, selected)
                }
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
                visible={!demoScene && !settings && active === w.id}
                onDirtyChange={(dirty) =>
                  setWorkspaces((prev) =>
                    prev.map((item) => (item.id === w.id ? { ...item, dirty } : item)),
                  )
                }
                onState={(state) => workspaceState(w.id, state)}
              />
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
      {!filesOpen && transferPanel}
    </>
  );
}
