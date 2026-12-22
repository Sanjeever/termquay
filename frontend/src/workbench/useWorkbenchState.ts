import {
  commandTasksTabID,
  agentTabID,
  logsTabID,
  dockerTabID,
  filesTabID,
} from './workspaceModules';

import { useAIActivity } from '../features/ai/useAIActivity';
import { eventError } from '../lib/errors.ts';
import { connectionStateLabel } from '../i18n/connectionState';
import { currentLocale } from '../i18n/index.ts';
import { useMessageState } from '../i18n/useMessageState.ts';
import { useTranslation } from 'react-i18next';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Events } from '@wailsio/runtime';
import { SystemRDPAvailable } from '../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type {
  ConnectionResource,
  Snippet,
  WorkspaceLayout,
} from '../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import type {
  Connection,
  ConnectionPreference,
  Group,
} from '../../bindings/github.com/Sanjeever/termquay/internal/store/models';
import type { RDPOptions } from '../features/rdp/RDPView';
import useTransfers from '../features/files/useTransfers';
import useAutomaticBackup from '../features/settings/useAutomaticBackup';
import useUpdates from '../features/settings/useUpdates';
import { localTerminalLabels } from '../features/terminal/localTerminal';
import type { CommandAttention } from '../features/terminal/commandAttention';
import useCommandRuns from '../features/terminal/useCommandRuns';
import type { CommandTasksRequest } from '../features/terminal/CommandTasksWorkspace';
import type { LogSource } from '../features/logs/LogSourcePane';
import { defaultShortcuts, type Shortcuts } from '../lib/shortcuts';
import useDraftRecovery from '../features/workspaces/useDraftRecovery';
import useWorkspaceRestore from '../features/workspaces/useWorkspaceRestore';
import type { CommandKind } from '../lib/commands';
import { useAppearance } from '../features/settings/AppearanceProvider';
import { type DemoScene } from '../features/demo/scenes';
import type { Workspace } from '../features/workspaces/workspace';
import useApplicationLock from '../features/settings/useApplicationLock';
import type { TransferBrowserRequest } from '../features/files/TransferBrowser';

export default function useWorkbenchState() {
  useTranslation();
  const { appearance, update: updateAppearance, beginPreview, endPreview } = useAppearance();
  const [demoScene, setDemoScene] = useState<DemoScene | null>(null);
  const [demoRevision, setDemoRevision] = useState(0);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [active, setActive] = useState('');
  const [catalog, setCatalog] = useState<{
    groups: Group[];
    connections: Connection[];
    session_only: boolean;
  }>();
  const appLock = useApplicationLock(!!catalog);
  const aiActivity = useAIActivity(!!catalog && !appLock.status?.locked && !demoScene);
  const [storageError, setStorageError] = useMessageState('');
  const [connectionDiagnosticsOpen, setConnectionDiagnosticsOpen] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [backgroundReady, setBackgroundReady] = useState(false);
  useEffect(() => {
    if (!catalog || catalogLoading || backgroundReady) return;
    let next = 0;
    const frame = requestAnimationFrame(() => {
      next = requestAnimationFrame(() => setBackgroundReady(true));
    });
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(next);
    };
  }, [catalog, catalogLoading, backgroundReady]);
  const automaticBackup = useAutomaticBackup(backgroundReady);
  const updates = useUpdates(backgroundReady);
  const [preferences, setPreferences] = useState<Record<string, ConnectionPreference | undefined>>(
    {},
  );
  const [preferenceError, setPreferenceError] = useMessageState('');
  const [preferenceLoadError, setPreferenceLoadError] = useMessageState('');
  const [portableError, setPortableError] = useMessageState('');
  const [portableFailure, setPortableFailure] = useState(0);
  const [dismissedPortable, setDismissedPortable] = useState(0);
  const portableGeneration = useRef(0);
  const [dialog, setDialog] = useState<{
    connection?: Connection;
    temporary: boolean;
    workspaceID?: string;
    rdpOptions?: RDPOptions;
  }>();
  const [rdpStart, setRDPStart] = useState<{ connection: Connection; options: RDPOptions }>();
  const [systemRDP, setSystemRDP] = useState(false);
  useEffect(() => {
    SystemRDPAvailable()
      .then(setSystemRDP)
      .catch((e) => setPreferenceError(e));
    return Events.On('rdp:system-error', (event) =>
      setPreferenceError(eventError(event.data as { error: string })),
    );
  }, [setPreferenceError]);
  const [settings, setSettings] = useState(false);
  const [settingsSection, setSettingsSection] = useState('appearance');
  const [transfersOpen, setTransfersOpen] = useState(false);
  const [filesTransfersOpen, setFilesTransfersOpen] = useState(false);
  const [transferReveal, setTransferReveal] = useState('');
  const [transferHeight, setTransferHeight] = useState(
    Number(localStorage.getItem('termquay.layout.transfer-height')) || 220,
  );
  const transfers = useTransfers(backgroundReady);
  const [fontSize, setFontSize] = useState(
    Math.max(11, Math.min(24, Number(localStorage.getItem('termquay.terminal.font-size')) || 14)),
  );
  const [palette, setPalette] = useState(false);
  const [paletteScope, setPaletteScope] = useState<'all' | CommandKind>('all');
  const [paletteQuery, setPaletteQuery] = useState('');
  const [paletteDraftTarget, setPaletteDraftTarget] = useState<{
    workspace: string;
    terminal: string;
  }>();
  const recentWorkspaces = useRef<string[]>([]);
  useEffect(() => {
    if (active)
      recentWorkspaces.current = [
        active,
        ...recentWorkspaces.current.filter((id) => id !== active),
      ].slice(0, 16);
  }, [active]);
  const [snippets, setSnippets] = useState<Snippet[]>([]);
  const [snippetError, setSnippetError] = useMessageState('');
  const [snippetInsert, setSnippetInsert] = useState<{
    snippet: Snippet;
    workspace: string;
    terminal: string;
    draft?: boolean;
  }>();
  const [fileCompareOpen, setFileCompareOpen] = useState(false);
  const [filesTab, setFilesTab] = useState(false);
  const [filesInitial, setFilesInitial] = useState<string>();
  const [filesRequest, setFilesRequest] = useState<TransferBrowserRequest>();
  const filesRequestSequence = useRef(0);
  const filesOpen =
    filesTab && active === filesTabID && !settings && !demoScene && !appLock.status?.locked;
  const [recordingOpen, setRecordingOpen] = useState(false);
  const [commandTasksTab, setCommandTasksTab] = useState(false);
  const [agentTab, setAgentTab] = useState(false);
  const agentOpen =
    agentTab && active === agentTabID && !settings && !demoScene && !appLock.status?.locked;
  const [logsTab, setLogsTab] = useState(false);
  const logsOpen =
    logsTab && active === logsTabID && !settings && !demoScene && !appLock.status?.locked;
  const [logsInitial, setLogsInitial] = useState<string>();
  const [logsRequest, setLogsRequest] = useState<LogSource>();
  const commandTasksOpen =
    commandTasksTab && active === commandTasksTabID && !settings && !demoScene;
  const [commandTasksRequest, setCommandTasksRequest] = useState<CommandTasksRequest>();
  const commandTasksRequestID = useRef(0);
  const [commandTasksCreated, setCommandTasksCreated] = useState(false);
  const commandRuns = useCommandRuns(backgroundReady || commandTasksOpen);
  useEffect(() => {
    if (commandTasksOpen) setCommandTasksCreated(true);
  }, [commandTasksOpen]);
  const [dockerTab, setDockerTab] = useState(false);
  const dockerOpen =
    dockerTab && active === dockerTabID && !settings && !demoScene && !appLock.status?.locked;
  const [diagnosticSnapshotsOpen, setDiagnosticSnapshotsOpen] = useState(false);
  const [dockerResource, setDockerResource] = useState<{
    workspace?: string;
    container?: string;
  }>();
  const [playbookConnection, setPlaybookConnection] = useState<Connection>();
  const [resourceRequest, setResourceRequest] = useState<{
    session: string;
    resource: ConnectionResource;
  }>();
  const lastSSH = useRef<{ id: string; connectionID: string }>();
  const localOpening = useRef(false);
  const [shortcuts, setShortcuts] = useState<Shortcuts>({ ...defaultShortcuts });
  const [shortcutError, setShortcutError] = useMessageState('');
  const current = workspaces.find((w) => w.id === active);
  const sshTarget =
    !settings && current?.ssh && current.connection
      ? `${current.connection.username}@${current.connection.host.includes(':') ? '[' + current.connection.host + ']' : current.connection.host}:${current.connection.port}`
      : '';
  const focusedWorkspace = useRef(current);
  focusedWorkspace.current = current;
  const localLabels = localTerminalLabels(workspaces);
  /* oxlint-disable react/exhaustive-deps -- Locale invalidates connection-state labels read through the shared translation helper. */
  const connectionSessions = useMemo(() => {
    const sessions = new Map<string, string[]>();
    for (const workspace of workspaces) {
      const states = sessions.get(workspace.connectionID) || [];
      states.push(connectionStateLabel(workspace.state || 'connecting'));
      sessions.set(workspace.connectionID, states);
    }
    return Object.fromEntries(sessions);
  }, [workspaces, currentLocale()]);
  /* oxlint-enable react/exhaustive-deps */
  const rdpGateways = workspaces
    .filter((workspace) => workspace.ssh && workspace.sessionID && workspace.state === 'connected')
    .map((workspace) => ({ id: workspace.sessionID!, name: workspace.name }));
  const latestWorkspaces = useRef(workspaces);
  latestWorkspaces.current = workspaces;
  const tabNavigation = useRef(false);
  const recovery = useDraftRecovery(!!catalog);
  const workspaceRestore = useWorkspaceRestore(!!catalog);
  const [restoreDialog, setRestoreDialog] = useState<WorkspaceLayout>();
  const [workspaceSetLayout, setWorkspaceSetLayout] = useState<WorkspaceLayout>();
  const restorePrompted = useRef(false);
  const select = useCallback((id: string, keyboard = false) => {
    tabNavigation.current = keyboard;
    setActive(id);
    setSettings(false);
  }, []);
  function openCommandTasks(
    section: CommandTasksRequest['section'] = 'execute',
    targets?: string[],
    task?: string,
    run?: string,
  ) {
    setCommandTasksTab(true);
    setCommandTasksRequest({
      id: ++commandTasksRequestID.current,
      section,
      run,
      targets:
        targets ??
        (section !== 'history' && current?.ssh && current.sessionID
          ? [current.sessionID]
          : undefined),
      task,
    });
    select(commandTasksTabID);
  }
  function openAgent() {
    setAgentTab(true);
    select(agentTabID);
  }
  function openAISettings() {
    setSettingsSection('ai');
    setSettings(true);
  }
  function openLogs(source?: LogSource) {
    if (!logsTab)
      setLogsInitial(source?.workspace || (current?.ssh ? current.sessionID : undefined));
    if (source) setLogsRequest({ ...source, id: crypto.randomUUID() });
    setLogsTab(true);
    select(logsTabID);
  }
  function openDocker(workspace?: string, container?: string) {
    const target = workspace || (current?.ssh ? current.sessionID : undefined);
    if (!dockerTab || target) setDockerResource({ workspace: target, container });
    setDockerTab(true);
    select(dockerTabID);
  }
  function openFileTransfers(workspace?: string, directory = '', selected: string[] = []) {
    if (workspace)
      setFilesRequest({ workspace, directory, selected, sequence: ++filesRequestSequence.current });
    if (!filesTab) setFilesInitial(current?.ssh ? current.sessionID : undefined);
    setFilesTab(true);
    setTransfersOpen(false);
    select(filesTabID);
  }
  function moveWorkspace(id: string, target: string) {
    setWorkspaces((prev) => {
      const from = prev.findIndex((w) => w.id === id);
      const to = prev.findIndex((w) => w.id === target);
      if (from < 0 || to < 0 || from === to) return prev;
      const next = [...prev];
      next.splice(to, 0, next.splice(from, 1)[0]);
      return next;
    });
  }
  function workspaceState(id: string, state: string) {
    setWorkspaces((prev) =>
      prev.map((w) => (w.id === id && w.state !== state ? { ...w, state } : w)),
    );
  }
  function workspaceAttention(id: string, attention?: CommandAttention) {
    setWorkspaces((prev) =>
      prev.some((w) => w.id === id && w.attention !== attention)
        ? prev.map((w) => (w.id === id ? { ...w, attention } : w))
        : prev,
    );
  }
  function exitDemo() {
    setDemoScene(null);
    endPreview();
  }
  const locked = appLock.locked;
  return {
    appearance,
    updateAppearance,
    beginPreview,
    demoScene,
    setDemoScene,
    demoRevision,
    setDemoRevision,
    workspaces,
    setWorkspaces,
    active,
    setActive,
    catalog,
    setCatalog,
    appLock,
    aiActivity,
    storageError,
    setStorageError,
    connectionDiagnosticsOpen,
    setConnectionDiagnosticsOpen,
    catalogLoading,
    setCatalogLoading,
    backgroundReady,
    automaticBackup,
    updates,
    preferences,
    setPreferences,
    preferenceError,
    setPreferenceError,
    preferenceLoadError,
    setPreferenceLoadError,
    portableError,
    setPortableError,
    portableFailure,
    setPortableFailure,
    dismissedPortable,
    setDismissedPortable,
    portableGeneration,
    dialog,
    setDialog,
    rdpStart,
    setRDPStart,
    systemRDP,
    settings,
    setSettings,
    settingsSection,
    setSettingsSection,
    transfersOpen,
    setTransfersOpen,
    filesTransfersOpen,
    setFilesTransfersOpen,
    transferReveal,
    setTransferReveal,
    transferHeight,
    setTransferHeight,
    transfers,
    fontSize,
    setFontSize,
    palette,
    setPalette,
    paletteScope,
    setPaletteScope,
    paletteQuery,
    setPaletteQuery,
    paletteDraftTarget,
    setPaletteDraftTarget,
    recentWorkspaces,
    snippets,
    setSnippets,
    snippetError,
    setSnippetError,
    snippetInsert,
    setSnippetInsert,
    fileCompareOpen,
    setFileCompareOpen,
    filesTab,
    setFilesTab,
    filesInitial,
    filesRequest,
    setFilesRequest,
    filesOpen,
    recordingOpen,
    setRecordingOpen,
    commandTasksTab,
    setCommandTasksTab,
    agentTab,
    setAgentTab,
    agentOpen,
    logsTab,
    setLogsTab,
    logsOpen,
    logsInitial,
    logsRequest,
    setLogsRequest,
    commandTasksOpen,
    commandTasksRequest,
    commandTasksCreated,
    commandRuns,
    dockerTab,
    setDockerTab,
    dockerOpen,
    diagnosticSnapshotsOpen,
    setDiagnosticSnapshotsOpen,
    dockerResource,
    setDockerResource,
    playbookConnection,
    setPlaybookConnection,
    resourceRequest,
    setResourceRequest,
    lastSSH,
    localOpening,
    latestWorkspaces,
    focusedWorkspace,
    select,
    locked,
    shortcuts,
    setShortcuts,
    shortcutError,
    setShortcutError,
    current,
    sshTarget,
    localLabels,
    connectionSessions,
    rdpGateways,
    tabNavigation,
    recovery,
    workspaceRestore,
    restoreDialog,
    setRestoreDialog,
    workspaceSetLayout,
    setWorkspaceSetLayout,
    restorePrompted,
    exitDemo,
    openCommandTasks,
    openAgent,
    openAISettings,
    openLogs,
    openDocker,
    openFileTransfers,
    moveWorkspace,
    workspaceState,
    workspaceAttention,
  };
}
