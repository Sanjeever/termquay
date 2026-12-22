import type useTerminalState from './useTerminalState';
import type { TerminalAction } from './TerminalView';
import { t as translate } from '../../i18n/index.ts';
import { message as uiMessage } from '../../i18n/messages.ts';
import { useEffect, useCallback, useRef } from 'react';
import { Clipboard } from '@wailsio/runtime';
import useTerminalCompletion from './useTerminalCompletion';
import { LocalTerminalHasClipboardImage } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';

import { terminalCopyText } from './terminalInput';
export const quickInputLimit = 65536;
export default function useTerminalInput(view: ReturnType<typeof useTerminalState>) {
  const {
    id,
    workspace,
    local,
    visible,
    fontSize,
    demoOutput,
    quickInputAvailable,
    reportError,
    clearError,
    connected,
    terminal,
    windowsInput,
    search,
    setSearchOpen,
    setSearchQuery,
    setPaste,
    confirmMultilinePaste,
    pendingPaste,
    setQuickInputOpen,
    quickInput,
    setQuickInput,
    locked,
    inputLocked,
    setZoom,
    setIntegrationOpen,
    setIntegrationMode,
    setupConsumed,
    setHelp,
    setPathCompletion,
    setSetupToken,
    integratedShell,
    shown,
    focusRequested,
    inputStream,
  } = view;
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
  }, [terminal, pendingPaste, setPaste, setIntegrationOpen, locked, connected, id, demoOutput]);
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
  function closeSearch() {
    setSearchOpen(false);
    search.current?.clearDecorations();
    terminal.current?.focus();
  }
  const pastePreviewRef = useCallback(
    (element: HTMLElement | null) => {
      if (element) return;
      requestAnimationFrame(() => {
        if (shown.current && !document.querySelector('[role=dialog]')) terminal.current?.focus();
      });
    },
    [shown, terminal],
  );
  return {
    complete,
    insert,
    completion,
    sendFrame,
    openIntegration,
    confirmPaste,
    appendQuickInput,
    insertQuickInput,
    action,
    closeSearch,
    pastePreviewRef,
  };
}
