import type useTerminalState from './useTerminalState';
import type useTerminalRecording from './useTerminalRecording';
import type useTerminalAttention from './useTerminalAttention';
import type useTerminalInput from './useTerminalInput';
import { quickInputLimit } from './useTerminalInput';
import type { TerminalAction } from './TerminalView';
import { t as translate } from '../../i18n/index.ts';
import Tooltip from '../../components/Tooltip';
import { errorMessage } from '../../lib/errors.ts';
import { type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  Button,
  DropdownTrigger,
  DropdownMenu,
  DropdownItem,
  PopoverContent,
} from '../../components/ui';
import { Dropdown, Popover } from '../../components/Popover';
import Icon from '../../components/Icon';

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
export default function TerminalToolbar({
  view,
  recording,
  attention,
  input,
}: {
  view: ReturnType<typeof useTerminalState>;
  recording: ReturnType<typeof useTerminalRecording>;
  attention: ReturnType<typeof useTerminalAttention>;
  input: ReturnType<typeof useTerminalInput>;
}) {
  const {
    local,
    containerConsole,
    visible,
    demoOutput,
    toolbarHost,
    showTools,
    onSnippets,
    onQuickInputSnippets,
    quickInputAvailable,
    error,
    clearError,
    connected,
    canAI,
    hasAISelection,
    aiReference,
    confirmMultilinePaste,
    setConfirmMultilinePaste,
    quickInputOpen,
    setQuickInputOpen,
    quickInput,
    setQuickInput,
    quickInputTrigger,
    quickInputID,
    locked,
    toggleInputLock,
    runningCommand,
    reminder,
    armingReminder,
    bellNotifications,
    armingBell,
    setTmuxOpen,
    setCommandIndexOpen,
    integration,
  } = view;
  const { setLogConfirm, log, setLogFormat, setPlayback, logBusy, setKeywordOpen, exportBuffer } =
    recording;
  const { toggleReminder, toggleBellNotifications } = attention;
  const { openIntegration, insertQuickInput, action } = input;

  return (
    <>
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
    </>
  );
}
