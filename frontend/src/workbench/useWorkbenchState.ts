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
import { defaultShortcuts, type Shortcuts } from '../lib/shortcuts';
import type { shortcutDefinitions } from '../lib/shortcuts';
import useDraftRecovery from '../features/workspaces/useDraftRecovery';
import useWorkspaceRestore from '../features/workspaces/useWorkspaceRestore';
import type { CommandKind } from '../lib/commands';
import { useAppearance } from '../features/settings/AppearanceProvider';
import type { Workspace } from '../features/workspaces/workspace';
import useApplicationLock from '../features/settings/useApplicationLock';

export default function useWorkbenchState() {
  useTranslation();
  const { appearance, update: updateAppearance } = useAppearance();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [active, setActive] = useState('');
  const [sidebarOwner, setSidebarOwner] = useState('');
  const [connectionHost, setConnectionHost] = useState<HTMLDivElement | null>(null);
  const [groupsVisible, setGroupsVisible] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState(() =>
    Math.max(
      220,
      Math.min(440, Number(localStorage.getItem('termquay.layout.connection-width')) || 272),
    ),
  );
  const [latencyHost, setLatencyHost] = useState<HTMLSpanElement | null>(null);
  const [catalog, setCatalog] = useState<{
    groups: Group[];
    connections: Connection[];
    session_only: boolean;
  }>();
  const appLock = useApplicationLock(!!catalog);
  const aiActivity = useAIActivity(!!catalog && !appLock.status?.locked);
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
    initialAddress?: string;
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
  function setDockerOpen(session: string, open: boolean) {
    setWorkspaces((items) =>
      items.map((item) =>
        item.sessionID === session ? { ...item, docker: { session, open } } : item,
      ),
    );
  }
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
  const restorePrompted = useRef(false);
  const select = useCallback((id: string, keyboard = false) => {
    tabNavigation.current = keyboard;
    setActive(id);
    setSettings(false);
  }, []);
  function openAISettings() {
    setSettingsSection('ai');
    setSettings(true);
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
  const locked = appLock.locked;
  function resizeSidebar(width: number) {
    setSidebarWidth(width);
    try {
      localStorage.setItem('termquay.layout.connection-width', String(width));
    } catch (error) {
      setPreferenceError(error);
    }
  }
  const sshDock =
    current?.sessionID && !(current.docker?.open && current.docker.session === current.sessionID)
      ? current.ssh
      : undefined;
  const sidebarVisible =
    !!current && !settings && (sshDock ? !!connectionHost : sidebarOwner === active);
  function toggleConnections() {
    if (!current) setGroupsVisible((value) => !value);
    else if (sidebarVisible) closeSidebar();
    else if (sshDock) sshDock.current?.toggleConnections();
    else setSidebarOwner(active);
  }
  function closeSidebar() {
    if (sshDock) sshDock.current?.toggleConnections();
    setSidebarOwner('');
    requestAnimationFrame(() => {
      if (current?.ssh) current.ssh.current?.focus();
      else current?.local?.terminal.current?.focus();
      current?.view?.current?.focus();
    });
  }
  const tabsChanged = useCallback(
    (id: string, active: string, files: string[], terminals: string[]) => {
      setWorkspaces((items) =>
        items.map((w) => (w.id === id ? { ...w, tabs: { active, files, terminals } } : w)),
      );
    },
    [],
  );
  const panelsChanged = useCallback((id: string, panels: Workspace['panels']) => {
    setWorkspaces((items) => items.map((w) => (w.id === id ? { ...w, panels } : w)));
  }, []);
  function sshAction(
    action: Extract<(typeof shortcutDefinitions)[number], { scope: 'ssh' }>['id'],
  ) {
    const ssh = current?.ssh?.current;
    if (!ssh || settings || !current || current.docker?.open) return;
    switch (action) {
      case 'toggleSidebar':
        if (sidebarVisible) closeSidebar();
        else ssh.toggleSidebar();
        break;
      case 'explorer':
        ssh.showFiles(true);
        break;
      case 'searchFiles':
        ssh.searchFiles();
        break;
      case 'bottomTerminal':
        ssh.toggleBottomTerminal();
        break;
      case 'pairFileAndTerminal':
        ssh.pairFileAndTerminal();
        break;
    }
  }
  return {
    tabsChanged,
    panelsChanged,
    sshAction,
    appearance,
    updateAppearance,
    workspaces,
    setWorkspaces,
    active,
    setActive,
    sidebarVisible,
    groupsVisible,
    toggleConnections,
    sidebarWidth,
    connectionHost,
    setConnectionHost,
    resizeSidebar,
    closeSidebar,
    latencyHost,
    setLatencyHost,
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
    setDockerOpen,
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
    restorePrompted,
    openAISettings,
    moveWorkspace,
    workspaceState,
    workspaceAttention,
  };
}
