import type { TerminalViewProps } from './TerminalView';
import { useTranslation } from 'react-i18next';
import { t as translate, currentLocale } from '../../i18n/index.ts';
import { message as uiMessage } from '../../i18n/messages.ts';
import { useMessageState } from '../../i18n/useMessageState.ts';
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Stream, System } from '@wailsio/runtime';
import { Terminal } from '@xterm/xterm';
import { SearchAddon } from '@xterm/addon-search';
import {
  addShellIntegration,
  shellDirectorySetup,
  powerShellIntegrationSetup,
  type CommandIndexEntry,
} from './shellIntegration';
import { addProgramStatus, type ProgramStatus } from './programStatus';
import { shellCompletionSetup } from './shellCompletionSetup';
import type { Reference } from '../../../bindings/github.com/Sanjeever/termquay/internal/ai/models';
import { useAppearance } from '../settings/AppearanceProvider';
import { monoFonts, monospaceFont, terminalTheme } from '../settings/appearance';

import { addWindowsInput } from './windowsInput';
import { addWebGLRenderer } from './webglRenderer';
const bundledMono = '14px "Geist Mono Variable"';
const terminalGlyphs = 'W─';
export default function useTerminalState(props: TerminalViewProps) {
  const {
    id,
    workspace,
    host = 'localhost',
    local = false,
    localContext,
    container: containerConsole = false,
    visible,
    fontSize,
    demoOutput,
    focusOnShow = true,
    toolbarHost,
    showTools = true,
    tmuxSession,
    tmuxAttached = false,
    tmuxAvailable = false,
    onTmuxAttach,
    onTmuxUnbind,
    onConnectionChange,
    onAttention,
    onProgramStatus,
    onActivate,
    onAIReference,
    onSnippets,
    onQuickInputSnippets,
    quickInputAvailable = false,
    onDirectory,
    onDirectoryStatus,
    onFile,
    onTitle,
  } = props;
  useTranslation();
  const locale = currentLocale();
  const container = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<{ source: string; message: unknown }>();
  const [streamError, setStreamError] = useMessageState('');
  const reportError = useCallback((source: string, error: unknown) => {
    setError({ source, message: error });
  }, []);
  const clearError = useCallback((source: string) => {
    setError((previous) => (previous?.source === source ? undefined : previous));
  }, []);
  const [connected, setConnected] = useState<boolean | null>(null);
  const terminal = useRef<Terminal>();
  const windowsInput = useRef<ReturnType<typeof addWindowsInput>>();
  const webgl = useRef<ReturnType<typeof addWebGLRenderer>>();
  useLayoutEffect(() => {
    Terminal.strings.promptLabel = translate('terminal:terminalInput');
    Terminal.strings.tooMuchOutput = translate('terminal:tooMuchOutput');
    terminal.current?.textarea?.setAttribute('aria-label', Terminal.strings.promptLabel);
  }, [locale]);
  const canAI =
    !!onAIReference && !!connected && !local && !containerConsole && demoOutput === undefined;
  const [hasAISelection, setHasAISelection] = useState(false);
  const [aiContext, setAIContext] = useState<{ x: number; y: number; reference: Reference }>();
  useEffect(() => {
    setAIContext(undefined);
    const term = terminal.current;
    if (!canAI || !term) {
      setHasAISelection(false);
      return;
    }
    setHasAISelection(term.hasSelection());
    const selection = term.onSelectionChange(() => setHasAISelection(term.hasSelection()));
    return () => selection.dispose();
  }, [canAI, id, workspace]);
  useEffect(() => {
    if (!visible) setAIContext(undefined);
  }, [visible]);
  function aiReference() {
    const text = terminal.current?.getSelection();
    if (canAI && text) onAIReference?.({ workspace, terminal: id, text });
  }
  const { appearance, dark, scheme } = useAppearance();
  const localEditor = useRef(appearance.localEditor);
  localEditor.current = appearance.localEditor;
  // xterm caches cell metrics and glyphs until its font option changes. Keep a
  // different family while the bundled Latin and box-drawing faces load.
  const [geistReady, setGeistReady] = useState(() =>
    document.fonts.check(bundledMono, terminalGlyphs),
  );
  const loadingFont = appearance.monoFont === 'geist' && !geistReady;
  const fontFamily = loadingFont ? monoFonts.system : monospaceFont(appearance);
  useEffect(() => {
    clearError('font');
    if (!loadingFont) return;
    let cancelled = false;
    document.fonts.load(bundledMono, terminalGlyphs).then(
      () => {
        if (!cancelled) setGeistReady(true);
      },
      (error) => {
        if (!cancelled) reportError('font', uiMessage('terminal:fontLoadFailed', { error }));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [loadingFont, reportError, clearError]);
  const colors = useMemo(
    () => terminalTheme(appearance.terminalPalette, dark, scheme),
    [appearance.terminalPalette, dark, scheme],
  );
  const renderer = local ? appearance.localTerminalRenderer : appearance.terminalRenderer;
  const requestFit = useRef<() => void>();
  const search = useRef<SearchAddon>();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [paste, setPaste] = useState<string>();
  const [confirmMultilinePaste, setConfirmMultilinePaste] = useState(true);
  const [unreadOutput, setUnreadOutput] = useState(false);
  const pendingPaste = useRef<{ text: string; onInserted?(): void }>();
  const [quickInputOpen, setQuickInputOpen] = useState(false);
  const [quickInput, setQuickInput] = useState('');
  const quickInputTrigger = useRef<HTMLButtonElement>(null);
  const quickInputID = useId();
  useEffect(() => {
    if (visible) return;
    setQuickInputOpen(false);
    if (pendingPaste.current?.onInserted) {
      pendingPaste.current = undefined;
      setPaste(undefined);
    }
  }, [visible]);
  const [locked, setLocked] = useState(false);
  const inputLocked = useRef(false);
  function toggleInputLock() {
    inputLocked.current = !inputLocked.current;
    setLocked(inputLocked.current);
  }
  const [zoom, setZoom] = useState(0);
  const [cwd, setCwd] = useState('');
  const [exitCode, setExitCode] = useState('');
  const [runningCommand, setRunningCommand] = useState(false);
  const [reminder, setReminder] = useState(false);
  const [armingReminder, setArmingReminder] = useState(false);
  const [bellNotifications, setBellNotifications] = useState(false);
  const [armingBell, setArmingBell] = useState(false);
  const bellEnabled = useRef(false);
  bellEnabled.current = bellNotifications;
  const attentionRequested = useRef(false);
  const program = useRef<ProgramStatus>();
  const programIntegration = useRef<ReturnType<typeof addProgramStatus>>();
  const currentCommand = useRef(0);
  const running = useRef(false);
  const reminderCommand = useRef<number>();
  const [integrationOpen, setIntegrationOpen] = useState(false);
  const [integrationMode, setIntegrationMode] = useState<'full' | 'directory'>('full');
  const setupConsumed = useRef(false);
  const [setupInserted, setSetupInserted] = useState(false);
  const setupPending = useRef(false);
  const directorySetupToken = useRef('');
  const [pathCompletion, setPathCompletion] = useState(false);
  const [setupToken, setSetupToken] = useState(() =>
    Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join(''),
  );
  const [tmuxOpen, setTmuxOpen] = useState(false);
  const [commandIndexOpen, setCommandIndexOpen] = useState(false);
  const [commandEntries, setCommandEntries] = useState<CommandIndexEntry[]>([]);
  const [powerShellReady, setPowerShellReady] = useState(false);
  const commandToken = useRef('');
  const [shell, setShell] = useState<'bash' | 'zsh' | 'powershell'>(
    localContext?.kind === 'powershell' ? 'powershell' : local && System.IsMac() ? 'zsh' : 'bash',
  );
  const integratedShell = useRef(shell);
  useEffect(() => {
    if (props.remoteShell === 'powershell' || props.remoteShell === 'pwsh') {
      setShell('powershell');
      integratedShell.current = 'powershell';
    }
  }, [props.remoteShell]);
  const shellSetup = useMemo(
    () =>
      shell === 'powershell'
        ? powerShellIntegrationSetup(host, setupToken, integrationMode === 'directory')
        : `{\n${integrationMode === 'directory' ? shellDirectorySetup(shell, host, setupToken) : shellCompletionSetup(shell, host, setupToken)}\n}`,
    [shell, host, setupToken, integrationMode],
  );
  const integration = useRef<ReturnType<typeof addShellIntegration>>();
  const shown = useRef(visible);
  shown.current = visible;
  const appFocused = useRef(document.hasFocus());
  const focusRequested = useRef(focusOnShow);
  focusRequested.current = focusOnShow;
  const inputStream = useRef<ReturnType<typeof Stream>>();
  const stateCallback = useRef(onConnectionChange);
  stateCallback.current = onConnectionChange;
  return {
    id,
    workspace,
    host,
    local,
    localContext,
    containerConsole,
    visible,
    fontSize,
    demoOutput,
    toolbarHost,
    showTools,
    tmuxSession,
    tmuxAttached,
    tmuxAvailable,
    remoteShell: props.remoteShell,
    onTmuxAttach,
    onTmuxUnbind,
    onAttention,
    onProgramStatus,
    onActivate,
    onAIReference,
    onSnippets,
    onQuickInputSnippets,
    quickInputAvailable,
    onDirectory,
    onDirectoryStatus,
    onFile,
    onTitle,
    container,
    error,
    setError,
    streamError,
    setStreamError,
    reportError,
    clearError,
    connected,
    setConnected,
    terminal,
    windowsInput,
    webgl,
    canAI,
    hasAISelection,
    aiContext,
    setAIContext,
    aiReference,
    appearance,
    dark,
    localEditor,
    fontFamily,
    colors,
    renderer,
    requestFit,
    search,
    searchOpen,
    setSearchOpen,
    searchQuery,
    setSearchQuery,
    paste,
    setPaste,
    confirmMultilinePaste,
    setConfirmMultilinePaste,
    unreadOutput,
    setUnreadOutput,
    pendingPaste,
    quickInputOpen,
    setQuickInputOpen,
    quickInput,
    setQuickInput,
    quickInputTrigger,
    quickInputID,
    locked,
    inputLocked,
    toggleInputLock,
    setIntegrationOpen,
    zoom,
    setZoom,
    cwd,
    setCwd,
    exitCode,
    setExitCode,
    runningCommand,
    setRunningCommand,
    reminder,
    setReminder,
    armingReminder,
    setArmingReminder,
    bellNotifications,
    setBellNotifications,
    armingBell,
    setArmingBell,
    bellEnabled,
    attentionRequested,
    program,
    programIntegration,
    currentCommand,
    running,
    reminderCommand,
    integrationOpen,
    integrationMode,
    setIntegrationMode,
    setupConsumed,
    setupInserted,
    setSetupInserted,
    setupPending,
    directorySetupToken,
    pathCompletion,
    setPathCompletion,
    setupToken,
    setSetupToken,
    tmuxOpen,
    setTmuxOpen,
    commandIndexOpen,
    setCommandIndexOpen,
    commandEntries,
    setCommandEntries,
    powerShellReady,
    setPowerShellReady,
    commandToken,
    shell,
    setShell,
    integratedShell,
    shellSetup,
    integration,
    shown,
    appFocused,
    focusRequested,
    inputStream,
    stateCallback,
  };
}
