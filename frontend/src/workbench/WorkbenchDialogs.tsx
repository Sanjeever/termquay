import type useWorkbenchState from './useWorkbenchState';
import type useWorkspaceServices from './useWorkspaceServices';
import type useWorkspaceLifecycle from './useWorkspaceLifecycle';
import type useWorkbenchPreferences from './useWorkbenchPreferences';
import type useWorkspaceConnections from './useWorkspaceConnections';
import type useWorkbenchCommands from './useWorkbenchCommands';

import Modal from '../components/Modal';
import { eventError, errorMessage } from '../lib/errors.ts';
import { t as translate } from '../i18n/index.ts';
import SelectControl from '../components/SelectControl';
import { lazy, Suspense } from 'react';
import { Button, ModalContent, ModalHeader, ModalBody, ModalFooter } from '../components/ui';
import { SetRDPClient } from '../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import HostTrustDialog from '../features/connections/HostTrustDialog';
import SSHChallengeDialog from '../features/connections/SSHChallengeDialog';
import ConnectionDiagnostics from '../features/connections/ConnectionDiagnostics';
import CommandPalette from '../components/CommandPalette';
import SnippetInsertDialog from '../features/terminal/SnippetInsertDialog';
import WorkspaceRestoreDialog from '../features/workspaces/WorkspaceRestoreDialog';
import WorkbenchCloseDialog from '../features/workspaces/WorkbenchCloseDialog';
const ConnectionDialog = lazy(() => import('../features/connections/ConnectionDialog'));
const WorkspaceSetsDialog = lazy(() => import('../features/workspaces/WorkspaceSetsDialog'));
const FileCompareDialog = lazy(() => import('../features/files/FileCompareDialog'));
const RecordingPlayer = lazy(() => import('../features/terminal/RecordingPlayer'));
const ServicesDialog = lazy(() => import('../features/tunnels/ServicesDialog'));
const ConnectionPlaybookDialog = lazy(
  () => import('../features/connections/ConnectionPlaybookDialog'),
);
const DiagnosticSnapshotsDialog = lazy(
  () => import('../features/monitor/DiagnosticSnapshotsDialog'),
);
export default function WorkbenchDialogs({
  state,
  serviceActions,
  lifecycle,
  settingsData,
  connections,
  menu,
}: {
  state: ReturnType<typeof useWorkbenchState>;
  serviceActions: ReturnType<typeof useWorkspaceServices>;
  lifecycle: ReturnType<typeof useWorkspaceLifecycle>;
  settingsData: ReturnType<typeof useWorkbenchPreferences>;
  connections: ReturnType<typeof useWorkspaceConnections>;
  menu: ReturnType<typeof useWorkbenchCommands>;
}) {
  const {
    workspaces,
    active,
    catalog,
    connectionDiagnosticsOpen,
    setConnectionDiagnosticsOpen,
    preferences,
    setPreferences,
    setPreferenceError,
    dialog,
    setDialog,
    rdpStart,
    setRDPStart,
    systemRDP,
    setFilesTransfersOpen,
    setTransferReveal,
    transfers,
    palette,
    setPalette,
    paletteScope,
    paletteQuery,
    setPaletteQuery,
    setPaletteDraftTarget,
    snippetError,
    snippetInsert,
    setSnippetInsert,
    fileCompareOpen,
    setFileCompareOpen,
    filesOpen,
    recordingOpen,
    setRecordingOpen,
    diagnosticSnapshotsOpen,
    setDiagnosticSnapshotsOpen,
    playbookConnection,
    setPlaybookConnection,
    current,
    rdpGateways,
    recovery,
    restoreDialog,
    setRestoreDialog,
    workspaceSetLayout,
    setWorkspaceSetLayout,
  } = state;
  const {
    servicesOpen,
    setServicesOpen,
    services,
    setServices,
    serviceError,
    setServiceError,
    openService,
    openPlaybookResource,
  } = serviceActions;
  const { workbenchClose, saveRDPResolution, attempt, restoreWorkspaces, openWorkspaceSet } =
    lifecycle;
  const { reload } = settingsData;
  const { connect } = connections;
  const { commands } = menu;

  return (
    <>
      {playbookConnection && (
        <Suspense fallback={<p role="status">{translate('common:loadingPlaybook')}</p>}>
          <ConnectionPlaybookDialog
            connection={playbookConnection}
            onOpen={openPlaybookResource}
            onClose={() => setPlaybookConnection(undefined)}
          />
        </Suspense>
      )}
      {dialog && (
        <Suspense fallback={<div role="status">{translate('common:loadingConnectionForm')}</div>}>
          <ConnectionDialog
            {...dialog}
            systemRDP={systemRDP}
            gateways={rdpGateways}
            preference={preferences[dialog.connection?.id || '']}
            groups={catalog?.groups || []}
            connections={catalog?.connections || []}
            busy={attempt.busy}
            connectionError={errorMessage(eventError(attempt))}
            connectionSteps={attempt.busy || errorMessage(eventError(attempt)) ? attempt.steps : []}
            onConnect={(connection, auth, options) =>
              connect(connection, auth, dialog.workspaceID, options)
            }
            onSaved={() => void reload()}
            onClose={() => {
              setDialog(undefined);
              attempt.clearError();
            }}
            onCancel={attempt.cancel}
          />
        </Suspense>
      )}
      <Modal
        isOpen={connectionDiagnosticsOpen}
        onClose={() => setConnectionDiagnosticsOpen(false)}
        size="2xl"
        className="app-dialog"
        scrollBehavior="inside"
      >
        <ModalContent>
          <ModalHeader>
            {translate('common:sSHConnectionDiagnostics')}
            {attempt.target}
          </ModalHeader>
          <ModalBody>
            <ConnectionDiagnostics
              steps={attempt.steps}
              workspace={attempt.connectedWorkspace}
              busy={attempt.busy}
            />
          </ModalBody>
          <ModalFooter>
            <Button variant="light" onPress={() => setConnectionDiagnosticsOpen(false)}>
              {translate('common:close')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
      <Modal isOpen={!!rdpStart} onClose={() => setRDPStart(undefined)} className="app-dialog">
        <ModalContent>
          <ModalHeader>{translate('common:connectToRemoteDesktop')}</ModalHeader>
          <ModalBody>
            {rdpStart && (
              <>
                <p>{rdpStart.connection.name}</p>
                <label className="form-field">
                  {translate('common:client')}
                  <SelectControl
                    value={rdpStart.options.client || 'internal'}
                    onChange={(e) =>
                      setRDPStart({
                        ...rdpStart,
                        options: {
                          ...rdpStart.options,
                          client: e.target.value,
                          gateway: e.target.value === 'system' ? '' : rdpStart.options.gateway,
                          resolution:
                            e.target.value !== 'system' &&
                            rdpStart.options.resolution === 'multimon'
                              ? 'dynamic'
                              : rdpStart.options.resolution,
                        },
                      })
                    }
                  >
                    <option value="internal">{translate('common:builtInClient')}</option>
                    <option value="system" disabled={!systemRDP}>
                      {translate('common:systemClientMstsc')}
                    </option>
                  </SelectControl>
                </label>
                {rdpStart.options.client !== 'system' && (
                  <label className="form-field">
                    {translate('common:connectionRoute')}
                    <SelectControl
                      value={rdpStart.options.gateway || ''}
                      onChange={(event) =>
                        setRDPStart({
                          ...rdpStart,
                          options: { ...rdpStart.options, gateway: event.target.value },
                        })
                      }
                    >
                      <option value="">{translate('common:direct')}</option>
                      {rdpGateways.map((gateway) => (
                        <option key={gateway.id} value={gateway.id}>
                          {translate('common:viaSSH')}
                          {gateway.name}
                        </option>
                      ))}
                    </SelectControl>
                  </label>
                )}
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={rdpStart.options.clipboard}
                    onChange={(e) =>
                      setRDPStart({
                        ...rdpStart,
                        options: { ...rdpStart.options, clipboard: e.target.checked },
                      })
                    }
                  />
                  {translate('common:textClipboard')}
                </label>
                <label className="form-field">
                  {translate('common:remoteResolution')}
                  <SelectControl
                    value={rdpStart.options.resolution}
                    onChange={(e) =>
                      setRDPStart({
                        ...rdpStart,
                        options: { ...rdpStart.options, resolution: e.target.value },
                      })
                    }
                  >
                    <option value="dynamic">{translate('common:fitWindow')}</option>
                    <option value="1280x800">1280 × 800</option>
                    <option value="1920x1080">1920 × 1080</option>
                    {rdpStart.options.client === 'system' && (
                      <option value="multimon">{translate('common:allMonitors')}</option>
                    )}
                  </SelectControl>
                </label>
              </>
            )}
          </ModalBody>
          <ModalFooter>
            <Button variant="light" onPress={() => setRDPStart(undefined)}>
              {translate('common:cancel')}
            </Button>
            <Button
              color="primary"
              onPress={async () => {
                if (!rdpStart) return;
                const launch = rdpStart;
                setRDPStart(undefined);
                try {
                  await saveRDPResolution(launch.connection.id, launch.options.resolution);
                  await SetRDPClient(launch.connection.id, launch.options.client || 'internal');
                  setPreferences((prev) => ({
                    ...prev,
                    [launch.connection.id]: {
                      ...prev[launch.connection.id]!,
                      rdp_client: launch.options.client || 'internal',
                    },
                  }));
                  await attempt.start(launch.connection, undefined, undefined, launch.options);
                } catch (e) {
                  setPreferenceError(e);
                }
              }}
            >
              {translate('common:connect')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
      <HostTrustDialog target={attempt.trust} onConfirm={attempt.confirm} />
      {servicesOpen && (
        <Suspense fallback={<div role="status">{translate('common:loadingRemoteServices')}</div>}>
          <ServicesDialog
            entries={services}
            connections={catalog?.connections || []}
            initial={current?.connectionID}
            error={serviceError}
            onChanged={(values) => {
              setServices(values);
              setServiceError('');
            }}
            onOpen={openService}
            onClose={() => setServicesOpen(false)}
          />
        </Suspense>
      )}
      {attempt.challenge && (
        <SSHChallengeDialog
          key={attempt.challenge.id}
          challenge={attempt.challenge}
          target={attempt.target}
          onAnswer={attempt.answer}
          onCancel={attempt.cancel}
        />
      )}
      {recordingOpen && (
        <Suspense
          fallback={<div role="status">{translate('common:loadingRecordingPlayback')}</div>}
        >
          <RecordingPlayer onClose={() => setRecordingOpen(false)} />
        </Suspense>
      )}
      {diagnosticSnapshotsOpen && (
        <Suspense fallback={<p role="status">{translate('common:loadingDiagnosticSnapshots')}</p>}>
          <DiagnosticSnapshotsDialog
            targets={workspaces
              .filter(
                (workspace) =>
                  workspace.ssh && workspace.sessionID && workspace.state === 'connected',
              )
              .map((workspace) => ({ id: workspace.sessionID!, name: workspace.name }))}
            initial={current?.ssh ? current.sessionID : undefined}
            onClose={() => setDiagnosticSnapshotsOpen(false)}
          />
        </Suspense>
      )}
      {fileCompareOpen && (
        <Suspense fallback={<div role="status">{translate('common:loadingFileComparison')}</div>}>
          <FileCompareDialog
            initialCompare
            targets={workspaces
              .filter((w) => !w.local && !w.rdp && w.sessionID && w.state === 'connected')
              .map((w) => ({ id: w.sessionID!, name: w.name }))}
            initial={current?.ssh ? current.sessionID : undefined}
            onTransfer={(item) => {
              transfers.accept([item]);
              setTransferReveal(item.id);
              if (filesOpen) setFilesTransfersOpen(true);
            }}
            onClose={() => setFileCompareOpen(false)}
          />
        </Suspense>
      )}
      {restoreDialog && (
        <WorkspaceRestoreDialog
          layout={restoreDialog}
          connections={catalog?.connections || []}
          openIDs={workspaces.map((w) => w.id)}
          onRestore={restoreWorkspaces}
          onClose={() => setRestoreDialog(undefined)}
        />
      )}
      {workspaceSetLayout && (
        <Suspense
          fallback={
            <div className="session-status" role="status">
              {translate('common:loadingWorkingSets')}
            </div>
          }
        >
          <WorkspaceSetsDialog
            layout={workspaceSetLayout}
            localCount={workspaces.filter((workspace) => !!workspace.local).length}
            connections={catalog?.connections || []}
            onOpen={openWorkspaceSet}
            onClose={() => setWorkspaceSetLayout(undefined)}
          />
        </Suspense>
      )}
      {palette && (
        <CommandPalette
          commands={commands}
          initialScope={paletteScope}
          initialQuery={paletteQuery}
          onClose={() => {
            setPalette(false);
            setPaletteQuery('');
            setPaletteDraftTarget(undefined);
          }}
          error={snippetError}
        />
      )}
      {snippetInsert && (
        <SnippetInsertDialog
          snippet={snippetInsert.snippet}
          draft={snippetInsert.draft}
          onClose={() => setSnippetInsert(undefined)}
          onInsert={(text) =>
            active === snippetInsert.workspace &&
            (snippetInsert.draft
              ? !!current?.ssh?.current?.appendQuickInput(text, snippetInsert.terminal)
              : current?.local
                ? !!current.local.terminal.current?.insert(text)
                : !!current?.ssh?.current?.insert(text, snippetInsert.terminal))
          }
        />
      )}
      <WorkbenchCloseDialog close={workbenchClose} keepDrafts={recovery.enabled} />
    </>
  );
}
