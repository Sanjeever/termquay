import { t as translate } from './i18n/index.ts';

import { lazy, Suspense } from 'react';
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

const DemoWorkbench = lazy(() => import('./features/demo/DemoWorkbench'));
export default function App() {
  const state = useWorkbenchState();
  const lifecycle = useWorkspaceLifecycle(state);
  const shells = useLocalShells(state, lifecycle);
  const settingsData = useWorkbenchPreferences(state, shells, lifecycle);
  const connections = useWorkspaceConnections(state, lifecycle);
  const keyboard = useWorkbenchShortcuts(state, lifecycle, shells, connections);
  const serviceActions = useWorkspaceServices(state, lifecycle, keyboard, connections);
  const workspaceCommands = useWorkspaceCommands(state, connections);
  const tools = toolCommands(state, serviceActions, shells, lifecycle, settingsData, connections);
  const menu = useWorkbenchCommands(state, shells, lifecycle, workspaceCommands, tools);
  const feedback = workbenchFeedback(state, lifecycle, connections);
  const {
    demoScene,
    demoRevision,
    workspaces,
    transfers,
    setTransferReveal,
    filesOpen,
    setFilesTransfersOpen,
    exitDemo,
    shortcuts,
    fontSize,
    appLock,
  } = state;
  const { selectDemoScene } = settingsData;
  return (
    <>
      <div className="live-workbench" hidden={demoScene !== null}>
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
            if (filesOpen) setFilesTransfersOpen(true);
          }}
        />
        {!demoScene && (
          <>
            <WorkbenchDialogs
              state={state}
              serviceActions={serviceActions}
              lifecycle={lifecycle}
              settingsData={settingsData}
              connections={connections}
              menu={menu}
            />
          </>
        )}
      </div>
      {demoScene && (
        <Suspense
          fallback={
            <div className="view-loading demo-loading" role="status">
              {translate('common:preparingDemo')}
            </div>
          }
        >
          <DemoWorkbench
            key={`${demoScene}-${demoRevision}`}
            scene={demoScene}
            onScene={selectDemoScene}
            onExit={exitDemo}
            shortcuts={shortcuts}
            fontSize={fontSize}
          />
        </Suspense>
      )}
      {appLock.status?.locked && <ApplicationLockScreen onUnlock={appLock.update} />}
    </>
  );
}
