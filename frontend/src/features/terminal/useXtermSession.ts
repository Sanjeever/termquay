import type useTerminalState from './useTerminalState';
import type useTerminalRecording from './useTerminalRecording';
import type useTerminalAttention from './useTerminalAttention';
import type useTerminalInput from './useTerminalInput';

import { t as translate } from '../../i18n/index.ts';
import { message as uiMessage } from '../../i18n/messages.ts';
import { eventError } from '../../lib/errors.ts';
import { useEffect } from 'react';
import { Stream, Events, Browser } from '@wailsio/runtime';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { SearchAddon } from '@xterm/addon-search';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { Unicode11Addon } from '@xterm/addon-unicode11';
import { searchHighlightLimit } from './TerminalSearch';
import { addShellIntegration } from './shellIntegration';
import { addProgramStatus } from './programStatus';
import { addTerminalFileLinks, absoluteLocalPath, type LocalFileReference } from './localFileLinks';
import { parseCompletionMessage, parseRecordedCommand } from './shellCompletionProtocol';
import {
  NotifyCommandFinished,
  NotifyTerminalAttention,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import {
  CloseTerminal,
  ResizeTerminal,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import {
  CloseLocalTerminal,
  OpenLocalTerminalFile,
  ChooseLocalTerminalFileDirectory,
  ResizeLocalTerminal,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import {
  CloseContainerTerminal,
  ResizeContainerTerminal,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';

import { addIMEInput } from './terminalInput';
import { addWindowsInput } from './windowsInput';

export default function useXtermSession(
  view: ReturnType<typeof useTerminalState>,
  recording: ReturnType<typeof useTerminalRecording>,
  attention: ReturnType<typeof useTerminalAttention>,
  input: ReturnType<typeof useTerminalInput>,
) {
  const {
    id,
    host,
    local,
    localContext,
    containerConsole,
    fontSize,
    demoOutput,
    container,
    setStreamError,
    reportError,
    clearError,
    setConnected,
    terminal,
    windowsInput,
    localEditor,
    fontFamily,
    colors,
    requestFit,
    search,
    setUnreadOutput,
    inputLocked,
    setCwd,
    setExitCode,
    setRunningCommand,
    setReminder,
    bellEnabled,
    attentionRequested,
    program,
    programIntegration,
    currentCommand,
    running,
    reminderCommand,
    setSetupInserted,
    setupPending,
    directorySetupToken,
    setCommandEntries,
    setPowerShellReady,
    commandToken,
    integration,
    shown,
    appFocused,
    focusRequested,
    inputStream,
    stateCallback,
  } = view;
  const { setLog } = recording;
  const { callbacks, publishAttention, acknowledgeAttention } = attention;
  const { complete } = input;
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
    const fileLinks =
      !containerConsole && demoOutput === undefined
        ? addTerminalFileLinks(
            term,
            localContext?.hostname ?? host,
            local ? { localKind: localContext?.kind ?? 'shell' } : { remote: true },
            (reference) => {
              if (local) void openLocalFile(reference);
              else callbacks.current.onFile?.(reference.path, reference.line);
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
    // ConPTY negotiates Windows input with DECSET 9001, including over SSH.
    const windows = !containerConsole ? addWindowsInput(term) : undefined;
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
      fileLinks?.dispose();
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
}
