import { t as translate } from '../../i18n/index.ts';
import { message as uiMessage } from '../../i18n/messages.ts';

import Tooltip from '../../components/Tooltip';
import { errorMessage } from '../../lib/errors.ts';
import { forwardRef, useImperativeHandle } from 'react';
import { Clipboard } from '@wailsio/runtime';
import { DropdownTrigger, DropdownMenu, DropdownItem } from '../../components/ui';
import { Dropdown } from '../../components/Popover';
import type { CommandAttention } from './commandAttention';
import { type ProgramStatus } from './programStatus';
import TerminalCompletion from './TerminalCompletionPanel';
import CommandHelpDialog from './CommandHelpDialog';
import Icon from '../../components/Icon';
import ErrorNotice from '../../components/ErrorNotice';
import type { Reference } from '../../../bindings/github.com/Sanjeever/termquay/internal/ai/models';
import '@xterm/xterm/css/xterm.css';
import { terminalCopyText } from './terminalInput';
import useTerminalState from './useTerminalState';
import useTerminalRecording from './useTerminalRecording';
import useTerminalInput from './useTerminalInput';
import useTerminalAttention from './useTerminalAttention';
import useXtermSession from './useXtermSession';
import useTerminalDisplay from './useTerminalDisplay';
import TerminalToolbar from './TerminalToolbar';
import TerminalOverlays from './TerminalOverlays';
import TerminalRecording from './TerminalRecording';
import TerminalInputDialogs from './TerminalInputDialogs';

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
export type TerminalViewProps = {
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
};
const TerminalView = forwardRef<TerminalHandle, TerminalViewProps>(
  function TerminalView(props, ref) {
    const view = useTerminalState(props);
    const recording = useTerminalRecording(view);
    const input = useTerminalInput(view);
    const attention = useTerminalAttention(view, input);
    const {
      id,
      workspace,
      local,
      visible,
      demoOutput,
      onAIReference,
      container,
      error,
      setError,
      streamError,
      reportError,
      connected,
      terminal,
      windowsInput,
      canAI,
      aiContext,
      setAIContext,
      colors,
      unreadOutput,
      locked,
      cwd,
      exitCode,
      setupInserted,
      help,
      setHelp,
      inputStream,
    } = view;
    const { logError, logErrorDismissed, setLogErrorDismissed, logConfirm } = recording;
    const { completion, sendFrame, openIntegration, insert, appendQuickInput, action } = input;
    useImperativeHandle(ref, () => ({
      appendQuickInput,
      action,
      insert,
      focus: () => terminal.current?.focus(),
      ended: () =>
        !!inputStream.current && inputStream.current.readyState === inputStream.current.CLOSED,
    }));
    useXtermSession(view, recording, attention, input);
    useTerminalDisplay(view, recording);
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
        <TerminalToolbar view={view} recording={recording} attention={attention} input={input} />
        <TerminalOverlays view={view} recording={recording} input={input} />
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
        <TerminalRecording view={view} recording={recording} />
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
        <TerminalInputDialogs view={view} attention={attention} input={input} />
      </div>
    );
  },
);
export default TerminalView;
