import Modal from '../../components/Modal';
import { useTranslation } from 'react-i18next';
import { t as translate, currentLocale } from '../../i18n/index.ts';
import { message as uiMessage } from '../../i18n/messages.ts';
import { useMessageState } from '../../i18n/useMessageState.ts';

import Tooltip from '../../components/Tooltip';
import { errorMessage, eventError } from '../../lib/errors.ts';
import {
  forwardRef,
  lazy,
  Suspense,
  useEffect,
  useCallback,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Stream, Events, Browser, System, Clipboard } from '@wailsio/runtime';
import {
  Button,
  DropdownTrigger,
  DropdownMenu,
  DropdownItem,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  PopoverContent,
} from '../../components/ui';
import { Dropdown, Popover } from '../../components/Popover';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { SearchAddon } from '@xterm/addon-search';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { Unicode11Addon } from '@xterm/addon-unicode11';
import TerminalSearch, { searchHighlightLimit } from './TerminalSearch';
import { addLogHighlights } from './logHighlights';
import {
  addShellIntegration,
  shellDirectorySetup,
  powerShellIntegrationSetup,
  type CommandIndexEntry,
} from './shellIntegration';
import type { CommandAttention } from './commandAttention';
import { programAttention } from './commandAttention';
import { addProgramStatus, type ProgramStatus } from './programStatus';
import { addLocalFileLinks, absoluteLocalPath, type LocalFileReference } from './localFileLinks';
import { parseCompletionMessage, parseRecordedCommand } from './shellCompletionProtocol';
import { shellCompletionSetup } from './shellCompletionSetup';
import useTerminalCompletion from './useTerminalCompletion';
import TerminalCompletion from './TerminalCompletionPanel';
import CommandHelpDialog from './CommandHelpDialog';
import SelectControl from '../../components/SelectControl';
import TmuxDialog from './TmuxDialog';
import {
  ExportTerminalBuffer,
  StartTerminalLog,
  StartTerminalRecording,
  PauseTerminalLog,
  FinishTerminalLog,
  OpenTerminalLogDirectory,
  GetTerminalLogStatus,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import {
  EnableCommandNotification,
  NotifyCommandFinished,
  NotifyTerminalAttention,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type { TerminalLogStatus } from '../../../bindings/github.com/Sanjeever/termquay/internal/ssh/models';
import Icon from '../../components/Icon';
import ErrorNotice from '../../components/ErrorNotice';
import type { Reference } from '../../../bindings/github.com/Sanjeever/termquay/internal/ai/models';
import { useAppearance } from '../settings/AppearanceProvider';
import { monoFonts, monospaceFont, terminalTheme } from '../settings/appearance';
import {
  CloseTerminal,
  ResizeTerminal,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import {
  CloseLocalTerminal,
  LocalTerminalHasClipboardImage,
  OpenLocalTerminalFile,
  ChooseLocalTerminalFileDirectory,
  ResizeLocalTerminal,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import {
  CloseContainerTerminal,
  ResizeContainerTerminal,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import '@xterm/xterm/css/xterm.css';
import { addIMEInput, terminalCopyText } from './terminalInput';
import { addWindowsInput } from './windowsInput';
import { addWebGLRenderer } from './webglRenderer';

const CommandIndexDialog = lazy(() => import('./CommandIndexDialog'));
const RecordingPlayer = lazy(() => import('./RecordingPlayer'));
const quickInputLimit = 65536;
const bundledMono = '14px "Geist Mono Variable"';
const terminalGlyphs = 'W─';

export type TerminalAction =
  | 'lineBreak'
  | 'find'
  | 'terminalCompletion'
  | 'directoryReporting'
  | 'commandHelp'
  | 'copy'
  | 'paste'
  | 'selectAll'
  | 'clear'
  | 'zoomIn'
  | 'zoomOut'
  | 'zoomReset';
export type TerminalHandle = {
  ended(): boolean;
  focus(): void;
  action(action: TerminalAction): void;
  insert(text: string): boolean;
  appendQuickInput?(text: string): boolean;
};
const TerminalView = forwardRef<
  TerminalHandle,
  {
    id: string;
    workspace: string;
    host?: string;
    local?: boolean;
    localContext?: { hostname: string; kind: string };
    container?: boolean;
    visible: boolean;
    fontSize: number;
    demoOutput?: string;
    focusOnShow?: boolean;
    toolbarHost?: HTMLElement | null;
    showTools?: boolean;
    tmuxSession?: string;
    tmuxAttached?: boolean;
    tmuxAvailable?: boolean;
    onTmuxAttach?(name: string): Promise<boolean>;
    onTmuxUnbind?(): void;
    onConnectionChange?(): void;
    onAttention?(state?: CommandAttention): void;
    onProgramStatus?(status?: ProgramStatus): void;
    onActivate?(): void;
    onAIReference?(reference: Reference): void;
    onSnippets(): void;
    onQuickInputSnippets?(): void;
    quickInputAvailable?: boolean;
    onDirectory?(path: string, host: string): void;
    onDirectoryStatus?(status: 'waiting' | 'inserted'): void;
    onFile?(path: string, line: number): void;
    onTitle?(title: string): void;
  }
>(function TerminalView(
  {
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
  },
  ref,
) {
  useTranslation();
  const locale = currentLocale();
  const container = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<{ source: string; message: unknown }>();
  const [streamError, setStreamError] = useMessageState('');
  const [logError, setLogError] = useMessageState('');
  const [logErrorDismissed, setLogErrorDismissed] = useState(false);
  function reportError(source: string, error: unknown) {
    setError({ source, message: error });
  }
  function clearError(source: string) {
    setError((previous) => (previous?.source === source ? undefined : previous));
  }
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
  const { appearance, dark } = useAppearance();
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
  }, [loadingFont]);
  const colors = terminalTheme(appearance.terminalPalette, dark);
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
  useEffect(() => {
    if (terminal.current)
      terminal.current.options.disableStdin =
        locked || connected !== true || demoOutput !== undefined;
    if (locked || connected === false) {
      complete.current.dismiss();
      pendingPaste.current = undefined;
      setPaste(undefined);
      setIntegrationOpen(false);
    }
  }, [locked, connected, id, demoOutput]);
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
  const [help, setHelp] = useState<{ command?: string }>();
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
  const [logConfirm, setLogConfirm] = useState(false);
  const [log, setLog] = useState<TerminalLogStatus>();
  const [logFormat, setLogFormat] = useState('asciicast');
  const [playback, setPlayback] = useState<'file' | 'current'>();
  const [logBusy, setLogBusy] = useState(false);
  const [recordingStarted, setRecordingStarted] = useState(0);
  const [recordingElapsed, setRecordingElapsed] = useState(0);
  useEffect(() => {
    if (!recordingStarted || !log?.recording || !connected || !visible) return;
    const update = () => setRecordingElapsed(Math.floor((Date.now() - recordingStarted) / 1000));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [recordingStarted, log?.recording, connected, visible]);
  async function startLog(format = logFormat) {
    if (logBusy) return;
    setLogBusy(true);
    clearError('log');
    setLogErrorDismissed(false);
    try {
      const value = await (format === 'asciicast'
        ? StartTerminalRecording(id)
        : StartTerminalLog(id));
      if (value.directory) {
        if (!log?.directory || log.finished || value.directory !== log.directory) {
          setRecordingStarted(Date.now());
          setRecordingElapsed(0);
        }
        setLog(value);
        setLogError('');
        setLogConfirm(false);
      }
    } catch (e) {
      reportError('log', e);
    } finally {
      setLogBusy(false);
    }
  }
  async function finishLog() {
    if (logBusy) return;
    setLogBusy(true);
    clearError('log');
    try {
      const value = await FinishTerminalLog(id);
      setLog(value);
      setLogError(
        eventError(value)
          ? uiMessage('terminal:recordingStopped', { value1: eventError(value) })
          : '',
      );
      setLogErrorDismissed(false);
    } catch (e) {
      reportError('log', e);
    } finally {
      setLogBusy(false);
    }
  }
  const [keywordOpen, setKeywordOpen] = useState(false);
  const [keyword, setKeyword] = useState('');
  async function exportBuffer() {
    clearError('export');
    try {
      const buffer = terminal.current?.buffer.active;
      if (!buffer) return;
      const lines: string[] = [];
      for (let y = 0; y < buffer.length; y++)
        lines.push(buffer.getLine(y)?.translateToString(true) || '');
      await ExportTerminalBuffer(lines.join('\n'));
      clearError('export');
    } catch (e) {
      reportError('export', e);
    }
  }
  async function pauseLog() {
    if (logBusy) return;
    setLogBusy(true);
    clearError('log');
    try {
      const value = await PauseTerminalLog(id);
      setLog(value);
      setLogError(
        eventError(value)
          ? uiMessage('terminal:recordingStopped', { value1: eventError(value) })
          : '',
      );
      setLogErrorDismissed(false);
      clearError('log');
    } catch (e) {
      reportError('log', e);
    } finally {
      setLogBusy(false);
    }
  }
  useEffect(() => {
    if (!log?.recording || !connected) return;
    let ended = false;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const value = await GetTerminalLogStatus(id);
        if (!ended) {
          setLog(value);
          setLogError(
            eventError(value)
              ? uiMessage('terminal:logRecordingStopped', { value1: eventError(value) })
              : '',
          );
          if (!value.error) setLogErrorDismissed(false);
        }
      } catch (e) {
        if (!ended) setLogError(e);
      } finally {
        if (!ended) timer = setTimeout(load, 2000);
      }
    }
    timer = setTimeout(load, 2000);
    return () => {
      ended = true;
      clearTimeout(timer);
    };
  }, [id, log?.recording, connected, setLogError]);
  const [shell, setShell] = useState<'bash' | 'zsh' | 'powershell'>(
    localContext?.kind === 'powershell' ? 'powershell' : local && System.IsMac() ? 'zsh' : 'bash',
  );
  const integratedShell = useRef(shell);
  const shellSetup = useMemo(
    () =>
      shell === 'powershell'
        ? powerShellIntegrationSetup(host, setupToken, integrationMode === 'directory')
        : `{\n${integrationMode === 'directory' ? shellDirectorySetup(shell, host, setupToken) : shellCompletionSetup(shell, host, setupToken)}\n}`,
    [shell, host, setupToken, integrationMode],
  );
  const integration = useRef<ReturnType<typeof addShellIntegration>>();
  const callbacks = useRef({
    onDirectory,
    onDirectoryStatus,
    onFile,
    onAttention,
    onProgramStatus,
    onActivate,
    onTitle,
    insert,
  });
  callbacks.current = {
    onDirectory,
    onDirectoryStatus,
    onFile,
    onAttention,
    onProgramStatus,
    onActivate,
    onTitle,
    insert,
  };
  const shown = useRef(visible);
  shown.current = visible;
  const appFocused = useRef(document.hasFocus());
  const publishAttention = useCallback((state?: CommandAttention) => {
    callbacks.current.onAttention?.(programAttention(program.current) ?? state);
  }, []);
  const acknowledgeAttention = useCallback(() => {
    if (
      !shown.current ||
      !appFocused.current ||
      terminal.current?.textarea !== document.activeElement
    )
      return;
    programIntegration.current?.acknowledge();
    if (attentionRequested.current) {
      attentionRequested.current = false;
      publishAttention(running.current ? 'running' : undefined);
    } else if (!running.current) publishAttention();
  }, [publishAttention]);
  const focusRequested = useRef(focusOnShow);
  focusRequested.current = focusOnShow;
  const inputStream = useRef<ReturnType<typeof Stream>>();
  const completion = useTerminalCompletion({
    id,
    workspace,
    visible,
    terminal,
    send: sendFrame,
    fail: (message) => reportError('completion', message),
    help: () => setHelp({}),
  });
  const complete = useRef(completion);
  complete.current = completion;
  const stateCallback = useRef(onConnectionChange);
  stateCallback.current = onConnectionChange;
  async function toggleReminder() {
    if (reminderCommand.current !== undefined) {
      reminderCommand.current = undefined;
      setReminder(false);
      return;
    }
    const term = terminal.current;
    const command = currentCommand.current;
    setArmingReminder(true);
    clearError('notification');
    try {
      await EnableCommandNotification();
      if (terminal.current === term && running.current && currentCommand.current === command) {
        reminderCommand.current = command;
        setReminder(true);
      }
    } catch (e) {
      if (terminal.current === term) reportError('notification', e);
    } finally {
      if (terminal.current === term) setArmingReminder(false);
    }
  }
  async function toggleBellNotifications() {
    if (bellNotifications) {
      setBellNotifications(false);
      return;
    }
    const term = terminal.current;
    setArmingBell(true);
    clearError('notification');
    try {
      await EnableCommandNotification();
      if (terminal.current === term) setBellNotifications(true);
    } catch (error) {
      if (terminal.current === term) reportError('notification', error);
    } finally {
      if (terminal.current === term) setArmingBell(false);
    }
  }
  useEffect(() => {
    if (demoOutput !== undefined) return;
    const clearAttention = () => {
      appFocused.current = true;
      acknowledgeAttention();
    };
    const off = [
      Events.On(Events.Types.Common.WindowFocus, clearAttention),
      Events.On(Events.Types.Common.WindowLostFocus, () => {
        appFocused.current = false;
      }),
      Events.On('terminal:notification-activated', (event) => {
        if (event.data === id) callbacks.current.onActivate?.();
      }),
      ...(local
        ? [
            Events.On('local-terminal:files-dropped', (event) => {
              const data = event.data as {
                id: string;
                text: string;
                error?: string;
                error_message?: unknown;
              };
              if (data.id !== id) return;
              if (data.error) reportError('input', eventError(data));
              else callbacks.current.insert(data.text);
            }),
          ]
        : []),
    ];
    return () => off.forEach((dispose) => dispose());
  }, [id, demoOutput, local, acknowledgeAttention]);
  useEffect(() => {
    if (visible) acknowledgeAttention();
  }, [visible, acknowledgeAttention]);
  function sendFrame(data: string): boolean {
    if (inputLocked.current) {
      reportError('input', translate('terminal:terminalInputLocked'));
      return false;
    }
    const stream = inputStream.current,
      bytes = new TextEncoder().encode(data);
    if (!stream || stream.readyState !== stream.OPEN) {
      reportError('completion', translate('terminal:terminalDisconnected'));
      return false;
    }
    if (stream.bufferedAmount + bytes.length + Math.ceil(bytes.length / 32768) > 256 * 1024) {
      reportError('completion', translate('terminal:inputQueueFullWaitForTheRemoteHost'));
      return false;
    }
    for (let offset = 0; offset < bytes.length; offset += 32768) {
      const chunk = bytes.subarray(offset, offset + 32768);
      const frame = new Uint8Array(chunk.length + 1);
      frame.set(chunk, 1);
      stream.send(frame);
    }
    return true;
  }
  function openIntegration(mode: 'full' | 'directory' = 'full') {
    completion.dismiss();
    setupConsumed.current = false;
    setIntegrationMode(mode);
    setPathCompletion(false);
    setSetupToken(
      Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
        byte.toString(16).padStart(2, '0'),
      ).join(''),
    );
    setIntegrationOpen(true);
  }
  function confirmPaste() {
    const pending = pendingPaste.current;
    if (!pending) return;
    if (pending.onInserted && (!visible || !quickInputAvailable || !connected)) return;
    if (!insert(pending.text, false, pending.onInserted)) return;
    pendingPaste.current = undefined;
    setPaste(undefined);
    terminal.current?.focus();
  }
  function insert(
    text: string,
    confirm = !local || confirmMultilinePaste,
    onInserted?: () => void,
  ): boolean {
    if (inputLocked.current) {
      reportError('input', translate('terminal:terminalInputLocked'));
      return false;
    }
    if (demoOutput !== undefined) {
      reportError('input', translate('terminal:demoTerminalsDoNotExecuteCommands'));
      return false;
    }
    const size = new TextEncoder().encode(text).length;
    if (size > 256 * 1024 - 16) {
      reportError('input', translate('terminal:pastedContentExceedsInputQueueLimit256KiB'));
      return false;
    }
    const stream = inputStream.current;
    const term = terminal.current;
    if (!term || !stream || stream.readyState !== stream.OPEN) {
      reportError('input', translate('terminal:terminalDisconnected'));
      return false;
    }
    const multiline = /[\r\n]/.test(text);
    if (
      onInserted &&
      multiline &&
      !confirm &&
      (!term.modes.bracketedPasteMode || term.options.ignoreBracketedPasteMode)
    ) {
      // Without paste delimiters, xterm sends newlines as Enter key bytes.
      reportError('input', uiMessage('terminal:quickInputRequiresBracketedPaste'));
      return false;
    }
    if (stream.bufferedAmount + size + Math.ceil(size / 32768) + 16 > 256 * 1024) {
      reportError('input', translate('terminal:inputQueueFullWaitForTheRemoteHost'));
      return false;
    }
    clearError('input');
    completion.dismiss();
    if (multiline && confirm) {
      pendingPaste.current = { text, onInserted };
      setPaste(text);
    } else {
      term.paste(text);
      onInserted?.();
    }
    return true;
  }
  function appendQuickInput(text: string) {
    if (!quickInputAvailable || !visible || !connected || inputLocked.current) return false;
    const next = quickInput ? `${quickInput}\n${text}` : text;
    if (next.length > quickInputLimit) return false;
    setQuickInput(next);
    setQuickInputOpen(true);
    return true;
  }
  function insertQuickInput() {
    if (!quickInputAvailable || !visible || !connected || inputLocked.current || !quickInput.trim())
      return;
    // oxlint-disable-next-line eslint/no-control-regex -- The draft is text; terminal control bytes are separate user actions.
    if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(quickInput)) {
      reportError('quick-input', uiMessage('terminal:quickInputControlCharacters'));
      return;
    }
    const text = quickInput;
    if (!insert(text, true, () => setQuickInput((current) => (current === text ? '' : current))))
      return;
    clearError('quick-input');
    setQuickInputOpen(false);
    if (!pendingPaste.current) requestAnimationFrame(() => terminal.current?.focus());
  }
  function action(name: TerminalAction) {
    const term = terminal.current;
    if (!term) return;
    if (name === 'directoryReporting') {
      openIntegration('directory');
      return;
    }
    if (name === 'lineBreak' && local) {
      sendFrame(windowsInput.current?.newline() ?? '\x1b[13;2u');
      term.focus();
      return;
    }
    if (name === 'find') {
      setSearchQuery(term.getSelection());
      setSearchOpen(true);
    }
    if (name === 'terminalCompletion') {
      clearError('completion');
      term.focus();
      if (integratedShell.current === 'powershell') sendFrame('\t');
      else completion.request();
      return;
    }
    if (name === 'commandHelp') {
      const command = completion.view?.context.command?.name;
      completion.dismiss();
      setHelp({ command });
      return;
    }
    if (name === 'copy' && term.hasSelection()) {
      const text = terminalCopyText(term.getSelection());
      (demoOutput === undefined ? Clipboard.SetText(text) : navigator.clipboard.writeText(text))
        .then(() => clearError('clipboard'))
        .catch((e) => reportError('clipboard', e));
    }
    if (name === 'paste' && demoOutput === undefined)
      Clipboard.Text()
        .then(async (value) => {
          if (terminal.current !== term) return;
          clearError('clipboard');
          if (value || !local) insert(value);
          else if (await LocalTerminalHasClipboardImage(id)) {
            if (terminal.current === term) sendFrame(windowsInput.current?.imagePaste() ?? '\x16');
          }
          requestAnimationFrame(() => {
            if (
              terminal.current === term &&
              shown.current &&
              focusRequested.current &&
              pendingPaste.current === undefined &&
              !document.querySelector('[role=dialog]')
            )
              term.focus();
          });
        })
        .catch((e) => {
          if (terminal.current === term) reportError('clipboard', e);
        });
    if (name === 'selectAll') term.selectAll();
    if (name === 'clear') term.clear();
    if (name === 'zoomIn') setZoom((v) => Math.min(36 - fontSize, v + 1));
    if (name === 'zoomOut') setZoom((v) => Math.max(9 - fontSize, v - 1));
    if (name === 'zoomReset') setZoom(0);
    if (name !== 'find' && name !== 'paste') term.focus();
  }
  useImperativeHandle(ref, () => ({
    appendQuickInput,
    action,
    insert,
    focus: () => terminal.current?.focus(),
    ended: () =>
      !!inputStream.current && inputStream.current.readyState === inputStream.current.CLOSED,
  }));
  /* oxlint-disable react/exhaustive-deps -- Terminal identity owns the PTY and xterm instance; appearance and size are updated by separate effects. */
  useEffect(() => {
    const term = new Terminal({
      fontFamily,
      fontSize,
      lineHeight: 1.3,
      minimumContrastRatio: 4.5,
      scrollback: 5000,
      cursorBlink: demoOutput === undefined,
      disableStdin: demoOutput !== undefined,
      allowProposedApi: true,
      theme: colors,
    });
    term.loadAddon(new Unicode11Addon());
    term.unicode.activeVersion = '11';
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(container.current!);
    const finder = new SearchAddon({ highlightLimit: searchHighlightLimit });
    term.loadAddon(finder);
    search.current = finder;
    term.loadAddon(
      new WebLinksAddon((event, uri) => {
        if (demoOutput !== undefined || !(event.ctrlKey || event.metaKey)) return;
        const url = new URL(uri);
        if (url.protocol === 'http:' || url.protocol === 'https:')
          Browser.OpenURL(url)
            .then(() => clearError('link'))
            .catch((e) => reportError('link', e));
      }),
    );
    terminal.current = term;
    let unread = false;
    const updateUnread = (written = false) => {
      const buffer = term.buffer.active;
      const behind = buffer.type === 'normal' && buffer.viewportY < buffer.baseY;
      const next = behind && (unread || written);
      if (next !== unread) {
        unread = next;
        setUnreadOutput(next);
      }
    };
    const outputEvents = [
      term.onScroll(() => updateUnread()),
      term.onWriteParsed(() => updateUnread(true)),
      term.onTitleChange((title) => callbacks.current.onTitle?.(title.slice(0, 512))),
      term.onBell(() => {
        if (
          demoOutput !== undefined ||
          attentionRequested.current ||
          (shown.current && appFocused.current && term.textarea === document.activeElement)
        )
          return;
        attentionRequested.current = true;
        publishAttention('attention');
        if (bellEnabled.current)
          NotifyTerminalAttention(id).catch((error) => {
            if (terminal.current === term) reportError('notification', error);
          });
      }),
    ];
    setCommandEntries([]);
    setPowerShellReady(false);
    commandToken.current = '';
    integration.current = addShellIntegration(
      term,
      (path, host) => {
        setupPending.current = false;
        setSetupInserted(false);
        directorySetupToken.current = '';
        setCwd(path);
        callbacks.current.onDirectory?.(path, host);
      },
      setExitCode,
      local ? undefined : (path, line) => callbacks.current.onFile?.(path, line),
      (kind) => complete.current.command(kind),
      (data) => {
        if (commandToken.current && data === `termquay;${commandToken.current};P;powershell`) {
          setPowerShellReady(true);
          setupPending.current = false;
          setSetupInserted(false);
          return;
        }
        const setup = parseCompletionMessage(data, directorySetupToken.current);
        if (setup?.kind === 'error') {
          reportError(
            'directory',
            setup.messageCode ? uiMessage(setup.messageCode) : setup.message,
          );
          directorySetupToken.current = '';
          setupPending.current = false;
          setSetupInserted(false);
          callbacks.current.onDirectoryStatus?.('waiting');
          return;
        }
        const command = parseRecordedCommand(data, commandToken.current);
        if (command !== undefined) integration.current?.recordCommand(command);
        else complete.current.receive(data);
      },
      (entries) => {
        setCommandEntries(entries);
        const latest = entries[entries.length - 1];
        if (!latest || demoOutput !== undefined) return;
        if (latest.duration === undefined) {
          attentionRequested.current = false;
          currentCommand.current = latest.id;
          running.current = true;
          setRunningCommand(true);
          publishAttention('running');
        } else if (running.current && currentCommand.current === latest.id) {
          attentionRequested.current = false;
          running.current = false;
          setRunningCommand(false);
          const failed = latest.exitCode !== undefined && latest.exitCode !== '0';
          publishAttention(
            shown.current && appFocused.current && term.textarea === document.activeElement
              ? undefined
              : failed
                ? 'failed'
                : 'completed',
          );
          if (reminderCommand.current === latest.id) {
            reminderCommand.current = undefined;
            setReminder(false);
            NotifyCommandFinished(id, failed).catch((e) => {
              if (terminal.current === term) reportError('notification', e);
            });
          }
        }
      },
    );
    const openLocalFile = async (reference: LocalFileReference) => {
      try {
        let directory = reference.directory ?? '';
        if (!absoluteLocalPath(reference.path) && !directory && localContext?.kind !== 'wsl') {
          directory = await ChooseLocalTerminalFileDirectory(id);
          if (!directory) return;
        }
        if (terminal.current !== term) return;
        await OpenLocalTerminalFile(
          id,
          reference.path,
          directory,
          reference.line,
          reference.column,
          localEditor.current,
        );
        if (terminal.current === term) clearError('link');
      } catch (error) {
        if (terminal.current === term) reportError('link', error);
      }
    };
    const localFiles =
      local && demoOutput === undefined
        ? addLocalFileLinks(
            term,
            localContext?.hostname ?? host,
            localContext?.kind ?? 'shell',
            (reference) => {
              void openLocalFile(reference);
            },
          )
        : undefined;
    if (local && demoOutput === undefined)
      programIntegration.current = addProgramStatus(term, (status) => {
        const previous = program.current;
        program.current = status;
        if (!status || status.state === 'idle' || status.state === 'working')
          attentionRequested.current = false;
        callbacks.current.onProgramStatus?.(status);
        publishAttention(
          attentionRequested.current ? 'attention' : running.current ? 'running' : undefined,
        );
        if (
          status &&
          ['blocked', 'done', 'error'].includes(status.state) &&
          (previous?.state !== status.state || previous.kind !== status.kind) &&
          !(shown.current && appFocused.current && term.textarea === document.activeElement)
        ) {
          attentionRequested.current = true;
          if (bellEnabled.current)
            NotifyTerminalAttention(id).catch((error) => {
              if (terminal.current === term) reportError('notification', error);
            });
        }
      });
    const ime = addIMEInput(term);
    const windows = local ? addWindowsInput(term) : undefined;
    windowsInput.current = windows;
    term.attachCustomKeyEventHandler(
      (event) => complete.current.key(event) && ime.key(event) && (windows?.key(event) ?? true),
    );
    const bufferChange = term.buffer.onBufferChange(() => complete.current.invalidate());
    const textarea = term.textarea,
      blur = () => complete.current.dismiss();
    textarea?.addEventListener('blur', blur);
    textarea?.addEventListener('focus', acknowledgeAttention);
    let fitFrame = 0;
    const fitVisible = () => {
      if (fitFrame) return;
      fitFrame = requestAnimationFrame(() => {
        fitFrame = 0;
        if (!shown.current || !container.current?.clientWidth || !container.current.clientHeight)
          return;
        const size = fit.proposeDimensions();
        if (size && (size.cols !== term.cols || size.rows !== term.rows)) fit.fit();
      });
    };
    requestFit.current = fitVisible;
    if (demoOutput !== undefined) {
      if (shown.current && container.current?.clientWidth) fit.fit();
      term.write(demoOutput);
      setConnected(true);
      if (shown.current && focusRequested.current) term.focus();
      const observer = new ResizeObserver(fitVisible);
      observer.observe(container.current!);
      return () => {
        outputEvents.forEach((event) => event.dispose());
        observer.disconnect();
        bufferChange.dispose();
        textarea?.removeEventListener('blur', blur);
        textarea?.removeEventListener('focus', acknowledgeAttention);
        cancelAnimationFrame(fitFrame);
        requestFit.current = undefined;
        integration.current?.dispose();
        integration.current = undefined;
        term.dispose();
        terminal.current = undefined;
        search.current = undefined;
      };
    }
    const stream = Stream(
      containerConsole ? 'container-terminal' : local ? 'local-terminal' : 'terminal',
    );
    inputStream.current = stream;
    let disposed = false;
    const fail = (e: unknown) => {
      if (!disposed) reportError('resize', e);
    };
    stream.onopen = () => {
      stream.send(new TextEncoder().encode(id));
      setConnected(true);
      setStreamError('');
      stateCallback.current?.();
      fitVisible();
      if (
        shown.current &&
        focusRequested.current &&
        !document.querySelector('[role=dialog][data-open=true]')
      )
        term.focus();
    };
    stream.onmessage = (event) => {
      const bytes = new Uint8Array(event.data);
      term.write(bytes, () => {
        if (stream.readyState !== stream.OPEN) return;
        const ack = new Uint8Array(5);
        ack[0] = 1;
        new DataView(ack.buffer).setUint32(1, bytes.length);
        stream.send(ack);
      });
    };
    stream.onclose = () => {
      if (!disposed) {
        running.current = false;
        reminderCommand.current = undefined;
        setRunningCommand(false);
        setReminder(false);
        programIntegration.current?.exited();
        publishAttention();
        complete.current.invalidate();
        setupPending.current = false;
        setSetupInserted(false);
        directorySetupToken.current = '';
        callbacks.current.onDirectoryStatus?.('waiting');
        setConnected(false);
        setLog((previous) =>
          previous ? { ...previous, recording: false, finished: true } : previous,
        );
        term.options.disableStdin = true;
        stateCallback.current?.();
      }
    };
    stream.onerror = () => {
      if (!disposed) setStreamError(uiMessage('terminal:terminalDataStreamInterrupted'));
    };
    const input = term.onData((data) => {
      if (inputLocked.current) return;
      if (setupPending.current && (data === '\r' || data === '\n' || data === '\x03')) {
        setupPending.current = false;
        setSetupInserted(false);
        callbacks.current.onDirectoryStatus?.('waiting');
      }
      complete.current.input(data);
      const bytes = new TextEncoder().encode(windows?.encode(data) ?? data);
      if (stream.readyState !== stream.OPEN) return;
      if (stream.bufferedAmount + bytes.length + Math.ceil(bytes.length / 32768) > 256 * 1024) {
        if (!disposed)
          reportError('input', translate('terminal:inputQueueFullWaitForTheRemoteHost'));
        return;
      }
      clearError('input');
      for (let offset = 0; offset < bytes.length; offset += 32768) {
        const chunk = bytes.subarray(offset, offset + 32768);
        const frame = new Uint8Array(chunk.length + 1);
        frame.set(chunk, 1);
        stream.send(frame);
      }
    });
    let pendingResize: { cols: number; rows: number } | undefined;
    let resizing = false;
    const sendResize = async () => {
      if (resizing) return;
      resizing = true;
      try {
        while (pendingResize && !disposed && stream.readyState === stream.OPEN) {
          const { cols, rows } = pendingResize;
          pendingResize = undefined;
          try {
            await (containerConsole
              ? ResizeContainerTerminal(id, cols, rows)
              : local
                ? ResizeLocalTerminal(id, cols, rows)
                : ResizeTerminal(id, cols, rows));
            if (!disposed) clearError('resize');
          } catch (error) {
            fail(error);
          }
        }
      } finally {
        resizing = false;
      }
    };
    const resize = term.onResize(({ cols, rows }) => {
      pendingResize = { cols, rows };
      void sendResize();
    });
    const observer = new ResizeObserver(fitVisible);
    observer.observe(container.current!);
    const unsubscribe = Events.On('terminal:error', (event) => {
      const data = event.data as { id: string; error: string };
      if (data.id === id && !disposed) setStreamError(eventError(data));
    });
    return () => {
      disposed = true;
      outputEvents.forEach((event) => event.dispose());
      ime.dispose();
      windows?.dispose();
      windowsInput.current = undefined;
      bufferChange.dispose();
      textarea?.removeEventListener('blur', blur);
      textarea?.removeEventListener('focus', acknowledgeAttention);
      integration.current?.dispose();
      integration.current = undefined;
      programIntegration.current?.dispose();
      localFiles?.dispose();
      programIntegration.current = undefined;
      program.current = undefined;
      observer.disconnect();
      cancelAnimationFrame(fitFrame);
      requestFit.current = undefined;
      unsubscribe();
      input.dispose();
      resize.dispose();
      stream.close();
      term.dispose();
      terminal.current = undefined;
      search.current = undefined;
      inputStream.current = undefined;
      (containerConsole
        ? CloseContainerTerminal(id)
        : local
          ? CloseLocalTerminal(id)
          : CloseTerminal(id)
      ).catch(() => {});
    };
  }, [id, demoOutput, setStreamError]);
  /* oxlint-enable react/exhaustive-deps */
  useEffect(() => {
    const term = terminal.current;
    const element = term?.element;
    if (!term || !element || !visible || !appearance.terminalCopyOnSelect) return;
    let selecting = false;
    let frame = 0;
    const start = (event: MouseEvent) => {
      if (event.button !== 0) return;
      selecting = true;
      cancelAnimationFrame(frame);
    };
    const finish = (event: MouseEvent) => {
      if (event.button !== 0 || !selecting) return;
      selecting = false;
      frame = requestAnimationFrame(() => {
        const text = term.getSelection();
        if (!text) return;
        const copied = terminalCopyText(text);
        (demoOutput === undefined
          ? Clipboard.SetText(copied)
          : navigator.clipboard.writeText(copied)
        )
          .then(() =>
            setError((previous) => (previous?.source === 'clipboard' ? undefined : previous)),
          )
          .catch((message) => setError({ source: 'clipboard', message }));
      });
    };
    element.addEventListener('mousedown', start, true);
    document.addEventListener('mouseup', finish);
    return () => {
      cancelAnimationFrame(frame);
      element.removeEventListener('mousedown', start, true);
      document.removeEventListener('mouseup', finish);
    };
  }, [id, visible, appearance.terminalCopyOnSelect, demoOutput]);
  useEffect(() => {
    const term = terminal.current;
    if (!term || renderer !== 'webgl') return;
    clearError('renderer');
    const instance = addWebGLRenderer(term, (error) =>
      reportError(
        'renderer',
        error === undefined
          ? uiMessage('terminal:webGLContextLostBasicRendererRestored')
          : uiMessage('terminal:webGLUnavailableUsingBasicRenderer', { value1: error }),
      ),
    );
    webgl.current = instance;
    instance.setVisible(shown.current);
    return () => {
      instance.dispose();
      webgl.current = undefined;
    };
  }, [id, demoOutput, renderer]);
  useEffect(() => {
    webgl.current?.setVisible(visible);
  }, [id, demoOutput, visible, renderer]);
  useEffect(() => {
    if (terminal.current)
      terminal.current.options.theme = terminalTheme(appearance.terminalPalette, dark);
  }, [id, dark, appearance.terminalPalette]);
  useEffect(() => {
    if (terminal.current && visible && appearance.terminalLogHighlight)
      return addLogHighlights(terminal.current, terminalTheme(appearance.terminalPalette, dark))
        .dispose;
  }, [id, visible, appearance.terminalLogHighlight, appearance.terminalPalette, dark]);
  useEffect(() => {
    if (terminal.current && visible && keyword)
      return addLogHighlights(
        terminal.current,
        terminalTheme(appearance.terminalPalette, dark),
        keyword,
      ).dispose;
  }, [id, visible, keyword, appearance.terminalPalette, dark]);
  useEffect(() => {
    const term = terminal.current;
    if (!term) return;
    const family = fontFamily;
    if (term.options.fontFamily !== family) {
      term.options.fontFamily = family;
      requestFit.current?.();
    }
  }, [id, fontFamily]);
  useEffect(() => {
    const term = terminal.current;
    if (!term) return;
    const size = Math.max(9, Math.min(36, fontSize + zoom));
    if (term.options.fontSize !== size) {
      term.options.fontSize = size;
      requestFit.current?.();
    }
  }, [id, fontSize, zoom]);
  useLayoutEffect(() => {
    if (visible) {
      requestFit.current?.();
      if (focusRequested.current && !document.activeElement?.closest('[role=tablist]'))
        terminal.current?.focus();
    }
  }, [id, visible]);
  function closeSearch() {
    setSearchOpen(false);
    search.current?.clearDecorations();
    terminal.current?.focus();
  }
  const pastePreviewRef = useCallback((element: HTMLElement | null) => {
    if (element) return;
    requestAnimationFrame(() => {
      if (shown.current && !document.querySelector('[role=dialog]')) terminal.current?.focus();
    });
  }, []);
  return (
    <div
      className="terminal-view"
      data-file-drop-target={
        local && visible && connected && !locked && demoOutput === undefined ? true : undefined
      }
      data-local-terminal-id={local ? id : undefined}
      onCopyCapture={(e) => {
        const term = terminal.current;
        if (!(e.target as HTMLElement).closest('.xterm') || !term?.hasSelection()) return;
        e.preventDefault();
        e.stopPropagation();
        e.clipboardData.setData('text/plain', terminalCopyText(term.getSelection()));
      }}
      onPasteCapture={(e) => {
        if (!(e.target as HTMLElement).closest('.xterm')) return;
        e.preventDefault();
        e.stopPropagation();
        const text = e.clipboardData.getData('text/plain');
        if (
          !text &&
          Array.from(e.clipboardData.files).some((file) => file.type.startsWith('image/'))
        ) {
          if (local) sendFrame(windowsInput.current?.imagePaste() ?? '\x16');
          else reportError('clipboard', uiMessage('terminal:imagePasteRequiresLocalTerminal'));
        } else insert(text);
      }}
    >
      <TerminalTools host={toolbarHost} visible={showTools}>
        <div className="terminal-tools">
          {onQuickInputSnippets && (
            <Popover
              placement="bottom-end"
              isOpen={visible && quickInputOpen}
              onOpenChange={setQuickInputOpen}
              triggerRef={quickInputTrigger}
            >
              <button
                ref={quickInputTrigger}
                type="button"
                className="icon-button"
                title={translate('terminal:quickInput')}
                aria-label={translate('terminal:quickInput')}
                aria-haspopup="dialog"
                aria-expanded={visible && quickInputOpen}
                aria-controls={visible && quickInputOpen ? quickInputID : undefined}
                onClick={() => setQuickInputOpen((open) => !open)}
              >
                <Icon name="code" width="15" />
              </button>
              <PopoverContent
                id={quickInputID}
                className="terminal-quick-input"
                aria-label={translate('terminal:quickInput')}
              >
                <textarea
                  autoFocus
                  aria-label={translate('terminal:commandDraft')}
                  rows={4}
                  maxLength={quickInputLimit}
                  spellCheck={false}
                  value={quickInput}
                  onChange={(event) => {
                    clearError('quick-input');
                    setQuickInput(event.target.value);
                  }}
                />
                {(error?.source === 'quick-input' || error?.source === 'input') && (
                  <p className="error" role="alert">
                    {errorMessage(error.message)}
                  </p>
                )}
                <div className="terminal-quick-input-actions">
                  <Button
                    size="sm"
                    variant="light"
                    isDisabled={!quickInputAvailable || !connected || locked}
                    onPress={() => {
                      setQuickInputOpen(false);
                      onQuickInputSnippets();
                    }}
                  >
                    {translate('terminal:commandSnippets')}
                  </Button>
                  <Button
                    size="sm"
                    color="primary"
                    isDisabled={!quickInputAvailable || !connected || locked || !quickInput.trim()}
                    onPress={insertQuickInput}
                  >
                    {translate('terminal:insertIntoTerminal')}
                  </Button>
                </div>
              </PopoverContent>
            </Popover>
          )}
          {demoOutput === undefined && (!local || locked) && (
            <button className="session-tool" aria-pressed={locked} onClick={toggleInputLock}>
              {locked ? translate('terminal:inputLockedUnlock') : translate('terminal:lockInput')}
            </button>
          )}
          {!containerConsole && !onQuickInputSnippets && (
            <Tooltip content={translate('terminal:commandSnippets')}>
              <button
                className="icon-button"
                aria-label={translate('terminal:commandSnippets')}
                disabled={demoOutput !== undefined || locked}
                onClick={onSnippets}
              >
                <Icon name="list" width="14" />
              </button>
            </Tooltip>
          )}
          <Tooltip content={translate('terminal:findInTerminal')}>
            <button
              className="icon-button"
              aria-label={translate('terminal:findInTerminal')}
              onClick={() => action('find')}
            >
              <Icon name="search" width="14" />
            </button>
          </Tooltip>
          <Dropdown>
            <DropdownTrigger>
              <Tooltip content={translate('terminal:terminalActions')}>
                <button className="icon-button" aria-label={translate('terminal:terminalActions')}>
                  <Icon name="more" width="14" />
                </button>
              </Tooltip>
            </DropdownTrigger>
            <DropdownMenu
              aria-label={translate('terminal:terminalActions')}
              disabledKeys={
                demoOutput !== undefined
                  ? ['paste', 'export', 'log', 'outputLog', 'tmux', 'integration']
                  : []
              }
              onAction={(key) => {
                if (
                  demoOutput !== undefined &&
                  ['paste', 'export', 'log', 'outputLog', 'tmux', 'integration'].includes(
                    String(key),
                  )
                )
                  return;
                if (key === 'lock') toggleInputLock();
                else if (key === 'keyword') setKeywordOpen((value) => !value);
                else if (key === 'confirmPaste') setConfirmMultilinePaste((value) => !value);
                else if (key === 'export') void exportBuffer();
                else if (key === 'tmux') setTmuxOpen(true);
                else if (key === 'integration') openIntegration();
                else if (key === 'previousCommand') integration.current?.previous();
                else if (key === 'commandOutput') integration.current?.selectOutput();
                else action(key as TerminalAction);
              }}
            >
              {local && demoOutput === undefined ? (
                <DropdownItem key="lock">
                  {translate(locked ? 'terminal:inputLockedUnlock' : 'terminal:lockInput')}
                </DropdownItem>
              ) : null}
              <DropdownItem key="copy">{translate('terminal:copy')}</DropdownItem>
              <DropdownItem key="paste">{translate('terminal:paste')}</DropdownItem>
              {local ? (
                <DropdownItem key="confirmPaste" closeOnSelect={false}>
                  {translate(
                    confirmMultilinePaste
                      ? 'terminal:allowDirectPaste'
                      : 'terminal:confirmPasteBeforeSending',
                  )}
                </DropdownItem>
              ) : null}
              <DropdownItem key="selectAll">{translate('terminal:selectAll')}</DropdownItem>
              <DropdownItem key="find" showDivider>
                {translate('terminal:find')}
              </DropdownItem>
              <DropdownItem key="clear">{translate('terminal:clearDisplay')}</DropdownItem>
              <DropdownItem key="zoomIn">{translate('terminal:increaseFontSize')}</DropdownItem>
              <DropdownItem key="zoomOut">{translate('terminal:decreaseFontSize')}</DropdownItem>
              <DropdownItem key="zoomReset" showDivider>
                {translate('terminal:resetFontSize')}
              </DropdownItem>
              {canAI ? (
                <DropdownItem key="aiReference" isDisabled={!hasAISelection} onPress={aiReference}>
                  {translate('terminal:attachToAIConversation')}
                </DropdownItem>
              ) : null}
              <DropdownItem key="previousCommand">
                {translate('terminal:jumpToPreviousCommand')}
              </DropdownItem>
              <DropdownItem key="commandOutput">
                {translate('terminal:selectLastCommandOutput')}
              </DropdownItem>
              <DropdownItem key="integration" isDisabled={!connected}>
                {translate('terminal:enableCurrentShellIntegration2')}
              </DropdownItem>
              {local ? (
                <DropdownItem key="directoryReporting" isDisabled={!connected}>
                  {translate('terminal:enableDirectoryReporting')}
                </DropdownItem>
              ) : null}
              <DropdownItem key="commandIndex" onPress={() => setCommandIndexOpen(true)}>
                {translate('terminal:commandsInThisSession2')}
              </DropdownItem>
              <DropdownItem
                key="bellNotifications"
                isDisabled={!connected || armingBell || demoOutput !== undefined}
                onPress={() => {
                  void toggleBellNotifications();
                }}
              >
                {translate(
                  bellNotifications
                    ? 'terminal:disableBellNotifications'
                    : 'terminal:enableBellNotifications',
                )}
              </DropdownItem>
              <DropdownItem
                key="reminder"
                isDisabled={
                  !connected || !runningCommand || armingReminder || demoOutput !== undefined
                }
                onPress={() => void toggleReminder()}
                endContent={reminder ? '✓' : null}
              >
                {translate('terminal:notifyOnCompletion')}
              </DropdownItem>
              <DropdownItem
                key="terminalCompletion"
                isDisabled={!connected || demoOutput !== undefined}
              >
                {translate('terminal:commandCompletion')}
              </DropdownItem>
              <DropdownItem key="commandHelp">
                {translate('terminal:pOSIXCommandReference2')}
              </DropdownItem>
              <DropdownItem
                key="tmux"
                className={local || containerConsole ? 'hidden' : ''}
                isDisabled={local || containerConsole || !connected}
              >
                {translate('terminal:tmuxSessions')}
              </DropdownItem>
              <DropdownItem key="keyword" showDivider>
                {translate('terminal:temporaryKeywordHighlighting')}
              </DropdownItem>
              <DropdownItem key="export">
                {translate('terminal:exportCurrentTerminalContent')}
              </DropdownItem>
              <DropdownItem
                key="log"
                className={local || containerConsole ? 'hidden' : ''}
                isDisabled={
                  local ||
                  containerConsole ||
                  !connected ||
                  logBusy ||
                  (!!log?.directory && !log.finished)
                }
                onPress={() => {
                  setLogFormat('asciicast');
                  setLogConfirm(true);
                }}
              >
                {translate('terminal:startRecording')}
              </DropdownItem>
              <DropdownItem
                key="outputLog"
                className={local || containerConsole ? 'hidden' : ''}
                isDisabled={
                  local ||
                  containerConsole ||
                  !connected ||
                  logBusy ||
                  (!!log?.directory && !log.finished)
                }
                onPress={() => {
                  setLogFormat('ansi');
                  setLogConfirm(true);
                }}
              >
                {translate('terminal:saveOutputLog')}
              </DropdownItem>
              <DropdownItem
                key="playback"
                isDisabled={demoOutput !== undefined}
                onPress={() => setPlayback('file')}
              >
                {translate('terminal:openTerminalRecording')}
              </DropdownItem>
            </DropdownMenu>
          </Dropdown>
        </div>
      </TerminalTools>
      {searchOpen && search.current && (
        <TerminalSearch addon={search.current} initialQuery={searchQuery} onClose={closeSearch} />
      )}
      {playback && (
        <Suspense fallback={<div role="status">{translate('terminal:loadingPlayback')}</div>}>
          <RecordingPlayer
            terminal={playback === 'current' ? id : undefined}
            onClose={() => setPlayback(undefined)}
          />
        </Suspense>
      )}
      {commandIndexOpen && (
        <Suspense
          fallback={<div role="status">{translate('terminal:loadingThisSessionSCommands')}</div>}
        >
          <CommandIndexDialog
            entries={commandEntries}
            enabled={completion.enabled || powerShellReady}
            pending={!!commandToken.current}
            canEnable={!!connected && !locked && demoOutput === undefined}
            onEnable={() => {
              setCommandIndexOpen(false);
              openIntegration();
            }}
            onGoTo={(id) => integration.current?.goTo(id) || false}
            onOutput={(id) => {
              if (!integration.current) throw uiMessage('terminal:terminalClosed');
              return integration.current.outputText(id);
            }}
            onClose={() => setCommandIndexOpen(false)}
          />
        </Suspense>
      )}
      {keywordOpen && (
        <div className="terminal-search">
          <input
            aria-label={translate('terminal:temporaryHighlightKeywords')}
            placeholder={translate('terminal:highlightKeywords')}
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            maxLength={128}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
                setKeyword('');
                setKeywordOpen(false);
                terminal.current?.focus();
              }
            }}
          />
          <button
            className="icon-button"
            aria-label={translate('terminal:clearTemporaryHighlighting')}
            onClick={() => {
              setKeyword('');
              setKeywordOpen(false);
            }}
          >
            <Icon name="close" width="14" />
          </button>
        </div>
      )}
      {tmuxSession && (
        <div className="terminal-tmux">
          <span>tmux · {tmuxSession}</span>
          {(!tmuxAttached || connected === false) && (
            <Button
              size="sm"
              variant="light"
              isDisabled={!tmuxAvailable}
              onPress={() => {
                void onTmuxAttach?.(tmuxSession);
              }}
            >
              {translate('terminal:reattach')}
            </Button>
          )}
          <Button size="sm" variant="light" onPress={onTmuxUnbind}>
            {translate('terminal:unbind')}
          </Button>
        </div>
      )}
      {tmuxOpen && (
        <TmuxDialog
          workspace={workspace}
          onInsert={insert}
          onAttach={onTmuxAttach}
          onClose={() => setTmuxOpen(false)}
        />
      )}
      <div
        className="terminal-canvas"
        ref={container}
        style={{ background: colors.background }}
        onContextMenu={(event) => {
          const text = terminal.current?.getSelection();
          if (!canAI || !text) return;
          event.preventDefault();
          setAIContext({
            x: event.clientX,
            y: event.clientY,
            reference: { workspace, terminal: id, text },
          });
        }}
        onKeyDownCapture={(event) => {
          if (!canAI || !(event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')))
            return;
          const text = terminal.current?.getSelection();
          if (!text) return;
          event.preventDefault();
          event.stopPropagation();
          const rect = event.currentTarget.getBoundingClientRect();
          setAIContext({
            x: rect.left + 40,
            y: rect.top + 40,
            reference: { workspace, terminal: id, text },
          });
        }}
      />
      {canAI && (
        <Dropdown
          isOpen={!!aiContext}
          onOpenChange={(open) => {
            if (!open) setAIContext(undefined);
          }}
          placement="bottom-start"
        >
          <DropdownTrigger>
            <button
              type="button"
              tabIndex={-1}
              aria-hidden={!aiContext}
              aria-label={translate('terminal:terminalSelectionMenu')}
              className="terminal-context-trigger"
              style={{ left: aiContext?.x || 0, top: aiContext?.y || 0 }}
            />
          </DropdownTrigger>
          <DropdownMenu
            aria-label={translate('terminal:terminalSelectionActions')}
            disabledKeys={locked ? ['paste'] : []}
            onAction={(key) => {
              const snapshot = aiContext;
              setAIContext(undefined);
              if (key === 'ai' && snapshot) onAIReference?.(snapshot.reference);
              else if (key === 'copy' && snapshot)
                Clipboard.SetText(terminalCopyText(snapshot.reference.text)).catch((e) =>
                  reportError('clipboard', e),
                );
              else if (key === 'paste') action('paste');
            }}
          >
            <DropdownItem key="copy">{translate('terminal:copy')}</DropdownItem>
            <DropdownItem key="paste">{translate('terminal:paste')}</DropdownItem>
            <DropdownItem key="ai" showDivider>
              {translate('terminal:attachToAIConversation')}
            </DropdownItem>
          </DropdownMenu>
        </Dropdown>
      )}
      {unreadOutput && (
        <button
          className="terminal-new-output"
          onClick={() => {
            terminal.current?.scrollToBottom();
            terminal.current?.focus();
          }}
        >
          <Icon name="up" width="12" style={{ transform: 'rotate(180deg)' }} />
          {translate('terminal:newOutput')}
        </button>
      )}
      <TerminalCompletion
        completion={completion}
        onHelp={(command) => {
          completion.dismiss();
          setHelp({ command });
        }}
      />
      {help && (
        <CommandHelpDialog
          initial={help.command}
          enabled={completion.enabled}
          onEnable={() => {
            setHelp(undefined);
            openIntegration();
          }}
          onClose={() => {
            setHelp(undefined);
            terminal.current?.focus();
          }}
        />
      )}
      {log?.directory && (
        <div className="session-status terminal-recording-status" role="status">
          <span className={log.recording ? 'recording-indicator' : ''}>
            {errorMessage(eventError(log))
              ? translate('terminal:recordingStoppedUnexpectedly')
              : !connected
                ? translate('terminal:recordingFinished')
                : log.finished
                  ? translate('terminal:saved2', {
                      value1:
                        log.format === 'asciicast'
                          ? translate('terminal:recordingNoun')
                          : translate('connections:logs'),
                    })
                  : log.recording
                    ? log.format === 'asciicast'
                      ? translate('terminal:recording')
                      : translate('terminal:logging')
                    : translate('terminal:paused')}
          </span>
          {log.format === 'asciicast' && !log.finished && (
            <span className="recording-duration" aria-hidden="true">
              {Math.floor(recordingElapsed / 60)
                .toString()
                .padStart(2, '0')}
              :{(recordingElapsed % 60).toString().padStart(2, '0')}
            </span>
          )}
          <Tooltip content={log.file || log.directory}>
            <span className="recording-file file-path">
              {log.format === 'asciicast' ? 'session.cast' : translate('terminal:aNSIOutputLog')}
            </span>
          </Tooltip>
          <div className="status-spacer" />
          {connected && !log.finished && (
            <>
              {log.recording ? (
                <button className="session-tool" disabled={logBusy} onClick={() => void pauseLog()}>
                  {translate('terminal:pause')}
                </button>
              ) : (
                <button
                  className="session-tool"
                  disabled={logBusy || !!errorMessage(eventError(log))}
                  onClick={() => void startLog(log.format === 'asciicast' ? 'asciicast' : 'ansi')}
                >
                  {translate('terminal:resume')}
                </button>
              )}
              <button className="session-tool" disabled={logBusy} onClick={() => void finishLog()}>
                {log.format === 'asciicast'
                  ? translate('terminal:finishRecording')
                  : translate('terminal:finishLogging')}
              </button>
            </>
          )}
          {!log.recording && log.format === 'asciicast' && (
            <button
              className="session-tool"
              disabled={logBusy}
              onClick={() => setPlayback(connected ? 'current' : 'file')}
            >
              {connected ? translate('terminal:play') : translate('terminal:openRecording')}
            </button>
          )}
          {connected ? (
            <button
              className="session-tool"
              onClick={() => {
                OpenTerminalLogDirectory(id)
                  .then(() => clearError('log'))
                  .catch((e) => reportError('log', e));
              }}
            >
              {translate('terminal:showInFolder')}
            </button>
          ) : (
            <button
              className="session-tool"
              onClick={() => {
                Clipboard.SetText(log.file || log.directory)
                  .then(() => clearError('clipboard'))
                  .catch((e) => reportError('clipboard', e));
              }}
            >
              {translate('terminal:copySaveLocation')}
            </button>
          )}
          {logError && (
            <button className="session-tool error" onClick={() => setLogErrorDismissed(false)}>
              {translate('terminal:viewError')}
            </button>
          )}
        </div>
      )}
      <Modal
        isOpen={logConfirm}
        onClose={() => {
          if (!logBusy) {
            setLogConfirm(false);
            clearError('log');
          }
        }}
        isDismissable={!logBusy}
        isKeyboardDismissDisabled={logBusy}
        className="app-dialog"
      >
        <ModalContent>
          <ModalHeader>
            {logFormat === 'asciicast'
              ? translate('terminal:startTerminalRecording')
              : translate('terminal:saveOutputLog2')}
          </ModalHeader>
          <ModalBody>
            <p>
              {logFormat === 'asciicast'
                ? translate('terminal:recordTerminalOutputFromNowOnForLocal')
                : translate('terminal:saveRawANSIOutputFromNowOnFor')}
            </p>
            <div className="recording-destination">
              <span className="muted">{translate('terminal:saveLocally')}</span>
              <span>
                {logFormat === 'asciicast'
                  ? translate('terminal:selectedFolderSeparateRecordingDirectorySessionCast')
                  : translate('terminal:selectedFolderSeparateSessionDirectoryAnsi')}
              </span>
            </div>
            <p className="muted">
              {translate('terminal:outputMayContainPasswordsTokensOrOtherSensitive')}
            </p>
            <details>
              <summary>{translate('terminal:recordingLimits')}</summary>
              <p className="muted">
                {logFormat === 'asciicast'
                  ? translate('terminal:stopsAt16MiBOr100000EventsAnd')
                  : translate('terminal:keepsUpToThree8MiBLogSegments')}
              </p>
            </details>
            <ErrorNotice
              message={error?.source === 'log' ? errorMessage(error.message) : ''}
              onDismiss={() => clearError('log')}
            />
          </ModalBody>
          <ModalFooter>
            <Button
              variant="light"
              isDisabled={logBusy}
              onPress={() => {
                setLogConfirm(false);
                clearError('log');
              }}
            >
              {translate('terminal:cancel')}
            </Button>
            <Button color="primary" isLoading={logBusy} onPress={() => void startLog()}>
              {logFormat === 'asciicast'
                ? translate('terminal:selectLocationAndStartRecording')
                : translate('terminal:selectLocationAndStartLogging')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
      <ErrorNotice
        message={logConfirm && error?.source === 'log' ? '' : errorMessage(error?.message || '')}
        onDismiss={() => setError(undefined)}
      />
      {logError && !logErrorDismissed && (
        <ErrorNotice message={logError} onDismiss={() => setLogErrorDismissed(true)} />
      )}
      {(connected !== true ||
        setupInserted ||
        (cwd && !local) ||
        (exitCode && exitCode !== '0') ||
        streamError) && (
        <div className="session-status">
          {setupInserted && <span role="status">{translate('terminal:setupInserted')}</span>}
          {connected !== true && (
            <span role="status">
              {connected === null
                ? translate('terminal:connecting')
                : translate('terminal:disconnected')}
            </span>
          )}
          {cwd && !local && (
            <Tooltip content={cwd}>
              <span className="file-path">{cwd}</span>
            </Tooltip>
          )}
          {exitCode && exitCode !== '0' && (
            <span className="error">
              {translate('terminal:exitCode3')}
              {exitCode}
            </span>
          )}
          {streamError && (
            <details className="error">
              <summary>{translate('terminal:terminalConnectionError')}</summary>
              {errorMessage(streamError)}
            </details>
          )}
        </div>
      )}
      <Modal
        isOpen={integrationOpen}
        onClose={() => setIntegrationOpen(false)}
        className="app-dialog"
      >
        <ModalContent>
          <ModalHeader>
            {translate(
              integrationMode === 'directory'
                ? 'terminal:enableDirectoryReporting'
                : 'terminal:currentShellIntegration',
            )}
          </ModalHeader>
          <ModalBody>
            <label className="form-field">
              Shell
              <SelectControl
                value={shell}
                onChange={(event) => setShell(event.target.value as 'bash' | 'zsh' | 'powershell')}
              >
                <option value="bash">
                  {integrationMode === 'directory' ? 'Bash' : 'Bash 4.4+'}
                </option>
                <option value="zsh">Zsh</option>
                <option value="powershell">PowerShell</option>
              </SelectControl>
            </label>
            <p className="muted">
              {translate(
                integrationMode === 'directory'
                  ? 'terminal:directoryReportingDescription'
                  : 'terminal:executeAtTheCurrentShellPromptItExpires',
              )}
            </p>
            {integrationMode === 'full' && shell !== 'powershell' && !containerConsole && (
              <label className="terminal-path-confirm">
                <input
                  type="checkbox"
                  checked={pathCompletion}
                  disabled={local && System.IsWindows()}
                  onChange={(event) => setPathCompletion(event.target.checked)}
                />
                {translate('terminal:confirmThisShellUsesTheSameFilesystemAs')}
              </label>
            )}
            <p className="muted">{translate('terminal:integrationInsertHint')}</p>
            <details ref={pastePreviewRef}>
              <summary>{translate('terminal:setupScript')}</summary>
              <pre className="paste-preview">{shellSetup}</pre>
            </details>
            {error?.source === 'input' && <ErrorNotice message={errorMessage(error.message)} />}
          </ModalBody>
          <ModalFooter>
            <Button variant="light" onPress={() => setIntegrationOpen(false)}>
              {translate('terminal:cancel')}
            </Button>
            <Button
              color="primary"
              onPress={() => {
                if (setupConsumed.current) return;
                if (insert(shellSetup, false)) {
                  integratedShell.current = shell;
                  setupConsumed.current = true;
                  clearError('directory');
                  clearError('completion');
                  if (integrationMode === 'directory') directorySetupToken.current = setupToken;
                  else {
                    commandToken.current = setupToken;
                    setPowerShellReady(false);
                    if (shell !== 'powershell')
                      completion.activate(
                        setupToken,
                        pathCompletion && !containerConsole && !(local && System.IsWindows()),
                      );
                  }
                  setupPending.current = true;
                  setSetupInserted(true);
                  callbacks.current.onDirectoryStatus?.('inserted');
                  setIntegrationOpen(false);
                }
              }}
            >
              {translate('terminal:insertIntoTerminal')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
      <Modal
        isOpen={paste !== undefined}
        onClose={() => {
          pendingPaste.current = undefined;
          setPaste(undefined);
          terminal.current?.focus();
        }}
        className="app-dialog"
      >
        <ModalContent>
          <ModalHeader>{translate('terminal:confirmMultilinePaste')}</ModalHeader>
          <ModalBody>
            <p>
              {translate(
                pendingPaste.current?.onInserted
                  ? 'terminal:integrationInsertHint'
                  : 'terminal:newlinesMayExecuteCommandsImmediatelyReviewTheContents',
              )}
            </p>
            <pre className="paste-preview" ref={pastePreviewRef}>
              {paste}
            </pre>
            {error?.source === 'input' && <ErrorNotice message={errorMessage(error.message)} />}
          </ModalBody>
          <ModalFooter>
            <Button
              variant="light"
              onPress={() => {
                pendingPaste.current = undefined;
                setPaste(undefined);
                terminal.current?.focus();
              }}
            >
              {translate('terminal:cancel')}
            </Button>
            <Button color="primary" onPress={confirmPaste}>
              {translate(
                pendingPaste.current?.onInserted
                  ? 'terminal:insertIntoTerminal'
                  : 'terminal:pasteIntoTerminal',
              )}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
});
export default TerminalView;

function TerminalTools({
  host,
  visible,
  children,
}: {
  host?: HTMLElement | null;
  visible: boolean;
  children: ReactNode;
}) {
  if (!visible) return null;
  return host ? createPortal(children, host) : children;
}
