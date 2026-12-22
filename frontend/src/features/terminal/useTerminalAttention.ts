import type useTerminalState from './useTerminalState';
import type useTerminalInput from './useTerminalInput';

import { eventError } from '../../lib/errors.ts';
import { useEffect, useCallback, useRef } from 'react';
import { Events } from '@wailsio/runtime';
import type { CommandAttention } from './commandAttention';
import { programAttention } from './commandAttention';
import { EnableCommandNotification } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';

export default function useTerminalAttention(
  view: ReturnType<typeof useTerminalState>,
  input: ReturnType<typeof useTerminalInput>,
) {
  const {
    id,
    local,
    visible,
    demoOutput,
    onAttention,
    onProgramStatus,
    onActivate,
    onDirectory,
    onDirectoryStatus,
    onFile,
    onTitle,
    reportError,
    clearError,
    terminal,
    setReminder,
    setArmingReminder,
    bellNotifications,
    setBellNotifications,
    setArmingBell,
    attentionRequested,
    program,
    programIntegration,
    currentCommand,
    running,
    reminderCommand,
    shown,
    appFocused,
  } = view;
  const { insert } = input;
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
  const publishAttention = useCallback(
    (state?: CommandAttention) => {
      callbacks.current.onAttention?.(programAttention(program.current) ?? state);
    },
    [program],
  );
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
  }, [
    appFocused,
    programIntegration,
    shown,
    terminal,
    running,
    attentionRequested,
    publishAttention,
  ]);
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
  }, [reportError, appFocused, id, demoOutput, local, acknowledgeAttention]);
  useEffect(() => {
    if (visible) acknowledgeAttention();
  }, [visible, acknowledgeAttention]);
  return {
    callbacks,
    publishAttention,
    acknowledgeAttention,
    toggleReminder,
    toggleBellNotifications,
  };
}
