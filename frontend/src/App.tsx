import UploadDialog from './features/files/UploadDialog';
import ApplicationLockScreen from './features/settings/ApplicationLockScreen';
import useWorkbenchState from './workbench/useWorkbenchState';
import useWorkspaceLifecycle from './workbench/useWorkspaceLifecycle';
import useLocalShells from './workbench/useLocalShells';
import useWorkbenchPreferences from './workbench/useWorkbenchPreferences';
import useWorkspaceConnections from './workbench/useWorkspaceConnections';
import useWorkbenchShortcuts from './workbench/useWorkbenchShortcuts';
import useWorkspaceServices from './workbench/useWorkspaceServices';
import useWorkspaceCommands from './workbench/useWorkspaceCommands';
import toolCommands from './workbench/toolCommands';
import useWorkbenchCommands from './workbench/useWorkbenchCommands';
import workbenchFeedback from './workbench/workbenchFeedback';
import WorkbenchFrame from './workbench/WorkbenchFrame';
import WorkbenchPages from './workbench/WorkbenchPages';
import WorkspaceSessions from './workbench/WorkspaceSessions';
import WorkbenchDialogs from './workbench/WorkbenchDialogs';

export default function App() {
  const state = useWorkbenchState();
  const lifecycle = useWorkspaceLifecycle(state);
  const shells = useLocalShells(state, lifecycle);
  const settingsData = useWorkbenchPreferences(state);
  const connections = useWorkspaceConnections(state, lifecycle);
  useWorkbenchShortcuts(state, lifecycle, shells, connections);
  const serviceActions = useWorkspaceServices(state, lifecycle, connections);
  const workspaceCommands = useWorkspaceCommands(state, connections);
  const tools = toolCommands(state, serviceActions, shells, lifecycle, connections);
  const menu = useWorkbenchCommands(state, shells, lifecycle, workspaceCommands, tools);
  const feedback = workbenchFeedback(state, lifecycle, connections);
  const { workspaces, transfers, setTransferReveal, appLock } = state;
  return (
    <>
      <div className="live-workbench">
        <WorkbenchFrame
          state={state}
          shells={shells}
          lifecycle={lifecycle}
          connections={connections}
        >
          <WorkbenchPages
            state={state}
            shells={shells}
            lifecycle={lifecycle}
            settingsData={settingsData}
            connections={connections}
            feedback={feedback}
          />
          <WorkspaceSessions
            serviceActions={serviceActions}
            state={state}
            shells={shells}
            lifecycle={lifecycle}
            connections={connections}
            feedback={feedback}
          />
        </WorkbenchFrame>
        <UploadDialog
          workspaces={workspaces
            .filter((workspace) => workspace.sessionID && workspace.state === 'connected')
            .map((workspace) => workspace.sessionID!)}
          onSubmitted={(items) => {
            transfers.accept(items);
            setTransferReveal(items[0].id);
            state.setTransfersOpen(true);
          }}
        />
        <WorkbenchDialogs
          state={state}
          serviceActions={serviceActions}
          lifecycle={lifecycle}
          settingsData={settingsData}
          connections={connections}
          menu={menu}
        />
      </div>
      {appLock.status?.locked && <ApplicationLockScreen onUnlock={appLock.update} />}
    </>
  );
}
