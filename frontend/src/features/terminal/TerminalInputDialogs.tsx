import type useTerminalState from './useTerminalState';
import type useTerminalAttention from './useTerminalAttention';
import type useTerminalInput from './useTerminalInput';

import Modal from '../../components/Modal';
import { t as translate } from '../../i18n/index.ts';
import { errorMessage } from '../../lib/errors.ts';
import { System } from '@wailsio/runtime';
import { Button, ModalContent, ModalHeader, ModalBody, ModalFooter } from '../../components/ui';
import SelectControl from '../../components/SelectControl';
import ErrorNotice from '../../components/ErrorNotice';

export default function TerminalInputDialogs({
  view,
  attention,
  input,
}: {
  view: ReturnType<typeof useTerminalState>;
  attention: ReturnType<typeof useTerminalAttention>;
  input: ReturnType<typeof useTerminalInput>;
}) {
  const {
    local,
    containerConsole,
    error,
    clearError,
    terminal,
    paste,
    setPaste,
    pendingPaste,
    setIntegrationOpen,
    integrationOpen,
    integrationMode,
    setupConsumed,
    setSetupInserted,
    setupPending,
    directorySetupToken,
    pathCompletion,
    setPathCompletion,
    setupToken,
    setPowerShellReady,
    commandToken,
    shell,
    setShell,
    integratedShell,
    shellSetup,
  } = view;
  const { callbacks } = attention;
  const { completion, confirmPaste, insert, pastePreviewRef } = input;

  return (
    <>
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
    </>
  );
}
