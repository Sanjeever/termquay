import type useWorkbenchState from './useWorkbenchState';
import type useWorkspaceServices from './useWorkspaceServices';
import type useLocalShells from './useLocalShells';
import type useWorkspaceLifecycle from './useWorkspaceLifecycle';
import type useWorkbenchPreferences from './useWorkbenchPreferences';
import type useWorkspaceConnections from './useWorkspaceConnections';

import { t as translate } from '../i18n/index.ts';
import { ExportDiagnostics } from '../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import { type WorkbenchCommand } from '../components/CommandPalette';
import { shortcutDefinitions, shortcutLabel } from '../lib/shortcuts';
import { demoScenes } from '../features/demo/scenes';

export default function toolCommands(
  state: ReturnType<typeof useWorkbenchState>,
  serviceActions: ReturnType<typeof useWorkspaceServices>,
  shells: ReturnType<typeof useLocalShells>,
  lifecycle: ReturnType<typeof useWorkspaceLifecycle>,
  settingsData: ReturnType<typeof useWorkbenchPreferences>,
  connections: ReturnType<typeof useWorkspaceConnections>,
) {
  const {
    catalog,
    appLock,
    setConnectionDiagnosticsOpen,
    setPreferenceError,
    setSettings,
    setSettingsSection,
    setTransfersOpen,
    setFilesTransfersOpen,
    filesOpen,
    setRecordingOpen,
    setDiagnosticSnapshotsOpen,
    setPlaybookConnection,
    shortcuts,
    current,
    select,
    openCommandTasks,
    openLogs,
    openDocker,
    openFileTransfers,
  } = state;
  const { setServicesOpen, services, openService } = serviceActions;
  const { localShells, openLocalShell } = shells;
  const { manageWorkspaceSets, attempt } = lifecycle;
  const { showDemo } = settingsData;
  const { openDialog } = connections;
  const commands: WorkbenchCommand[] = [
    {
      id: 'new',
      label: translate('common:newConnection'),
      shortcut: shortcutLabel(shortcuts.newConnection),
      kind: 'command',
      run: () => openDialog(false),
    },
    {
      id: 'quick',
      label: translate('common:quickConnect'),
      kind: 'command',
      run: () => openDialog(true),
    },
    ...demoScenes.map((scene) => ({
      id: `demo-${scene.id}`,
      label: scene.label,
      search: translate('common:demoMode'),
      kind: 'command' as const,
      queryOnly: true,
      run: () => showDemo(scene.id),
    })),
    ...localShells.map((shell) => ({
      id: `local-${shell.id}`,
      label: translate('common:localTerminal2', { value1: shell.name }),
      kind: 'command' as const,
      run: () => {
        void openLocalShell(shell.id);
      },
    })),
    {
      id: 'connections',
      label: translate('common:openConnectionCenter'),
      kind: 'command',
      run: () => select(''),
    },
    {
      id: 'workspace-sets',
      label: translate('common:manageNamedWorkingSets'),
      kind: 'command',
      run: manageWorkspaceSets,
    },
    ...(appLock.status?.available
      ? [
          {
            id: 'lock-application',
            label: translate('common:lockApplication'),
            kind: 'command' as const,
            run: () => {
              void appLock.lock();
            },
          },
        ]
      : []),
    ...(current?.connectionID &&
    catalog?.connections.find((item) => item.id === current.connectionID)
      ? [
          {
            id: 'playbook',
            label: translate('common:openConnectionPlaybook'),
            kind: 'command' as const,
            run: () =>
              setPlaybookConnection(
                catalog.connections.find((item) => item.id === current.connectionID),
              ),
          },
        ]
      : []),
    ...(current?.ssh
      ? [
          {
            id: 'files',
            label: translate('common:showRemoteFiles'),
            shortcut: shortcutLabel(shortcuts.focusRemotePath),
            priority: 2,
            kind: 'command' as const,
            run: () => current.ssh?.current?.showFiles(true),
          },
          {
            id: 'toggle-ai',
            label: translate('ai:aIAssistant'),
            shortcut: shortcutLabel(shortcuts.toggleAI),
            kind: 'command' as const,
            run: () => current.ssh?.current?.toggleAI(),
          },
          {
            id: 'monitor',
            label: translate('common:toggleMonitoringPanel'),
            priority: 2,
            kind: 'command' as const,
            run: () => current.ssh?.current?.toggleMonitor(),
          },
          {
            id: 'focus',
            label: translate('common:toggleFocusMode'),
            kind: 'command' as const,
            run: () => current.ssh?.current?.toggleFocus(),
          },
        ]
      : []),
    ...(current?.ssh || current?.local
      ? shortcutDefinitions
          .filter((d) => d.scope === 'terminal')
          .filter((d) => d.id !== 'lineBreak' || current?.local)
          .map((d) => ({
            id: `terminal-${d.id}`,
            label: d.label,
            detail: shortcutLabel(shortcuts[d.id]),
            kind: 'command' as const,
            run: () => {
              if (current.local) current.local.terminal.current?.action(d.id);
              else current.ssh?.current?.terminalAction(d.id);
            },
          }))
      : []),
    ...(current?.ssh || current?.local
      ? shortcutDefinitions
          .filter((d) => d.id !== 'focusRemotePath' && d.id !== 'toggleAI')
          .filter((d) => d.scope === 'workspace' || (d.scope === 'local' && current?.local))
          .map((d) => ({
            id: d.id,
            label: d.label,
            detail: shortcutLabel(shortcuts[d.id]),
            kind: 'command' as const,
            run: () => {
              if (current.local) current.local.terminal.current?.workspaceAction(d.id);
              else if (d.scope === 'workspace') current.ssh?.current?.workspaceAction(d.id);
            },
          }))
      : []),
    {
      id: 'transfers',
      label: translate('common:viewTransfers'),
      kind: 'command',
      run: () => (filesOpen ? setFilesTransfersOpen(true) : setTransfersOpen(true)),
    },
    {
      id: 'command-tasks',
      label: translate('common:multiHostOperations2'),
      search: translate('common:executeCommandBatchManageTask'),
      kind: 'command',
      run: () => openCommandTasks(),
    },
    {
      id: 'inspections',
      label: translate('common:multiHostInspection2'),
      search: translate('common:inspectBaselineCompare'),
      kind: 'command',
      run: () => openCommandTasks('inspect'),
    },
    {
      id: 'command-history',
      label: translate('common:viewTaskHistory'),
      kind: 'command',
      run: () => openCommandTasks('history'),
    },
    {
      id: 'multi-source-logs',
      label: translate('common:multiSourceLogs2'),
      search: translate('common:logsFilesSystemdDockerCrossHostSideBy'),
      kind: 'command',
      run: openLogs,
    },
    {
      id: 'services',
      label: translate('common:manageRemoteServices'),
      kind: 'command',
      run: () => setServicesOpen(true),
    },
    ...services.map((entry) => ({
      id: `service-${entry.connection_id}-${entry.name}`,
      label: translate('common:openService', { value1: entry.name }),
      detail: catalog?.connections.find((c) => c.id === entry.connection_id)?.name,
      search: translate('common:remoteServiceTunnel'),
      kind: 'command' as const,
      run: () => {
        void openService(entry).catch((e) => setPreferenceError(e));
      },
    })),
    {
      id: 'docker',
      label: translate('common:dockerContainerWorkspace'),
      search: translate('docker:searchKeywords'),
      kind: 'command',
      run: () => openDocker(),
    },
    {
      id: 'diagnostic-snapshots',
      label: translate('common:collectAndCompareDiagnosticSnapshots'),
      kind: 'command',
      run: () => setDiagnosticSnapshotsOpen(true),
    },
    {
      id: 'file-compare',
      label: translate('common:manageCompareAndCopyFilesAcrossWorkspaces'),
      kind: 'command',
      run: openFileTransfers,
    },
    {
      id: 'recording-playback',
      label: translate('common:openTerminalRecording'),
      search: translate('common:playbackCastLocal'),
      kind: 'command',
      run: () => setRecordingOpen(true),
    },
    ...(current?.ssh
      ? [
          {
            id: 'sudo-edit',
            label: translate('common:editFileWithSudo'),
            kind: 'command' as const,
            run: () => current.ssh?.current?.sudoEdit(),
          },
        ]
      : []),
    {
      id: 'diagnostics',
      label: translate('common:exportRedactedDiagnostics'),
      kind: 'command',
      run: () => {
        ExportDiagnostics().catch((e) => setPreferenceError(e));
      },
    },
    ...(attempt.steps.length
      ? [
          {
            id: 'connection-diagnostics',
            label: translate('common:viewLastSSHConnectionDiagnostics'),
            kind: 'command' as const,
            run: () => setConnectionDiagnosticsOpen(true),
          },
        ]
      : []),
    {
      id: 'settings',
      label: translate('common:openSettings'),
      shortcut: shortcutLabel(shortcuts.settings),
      kind: 'command',
      run: () => setSettings(true),
    },
    {
      id: 'about',
      label: translate('common:aboutTermQuay'),
      kind: 'command',
      run: () => {
        setSettingsSection('about');
        setSettings(true);
      },
    },
  ];
  return commands;
}
