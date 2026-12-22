import type useTerminalState from './useTerminalState';
import type useTerminalRecording from './useTerminalRecording';

import { message as uiMessage } from '../../i18n/messages.ts';
import { useEffect, useLayoutEffect } from 'react';
import { Clipboard } from '@wailsio/runtime';
import { addLogHighlights } from './logHighlights';
import { terminalTheme } from '../settings/appearance';

import { terminalCopyText } from './terminalInput';
import { addWebGLRenderer } from './webglRenderer';

export default function useTerminalDisplay(
  view: ReturnType<typeof useTerminalState>,
  recording: ReturnType<typeof useTerminalRecording>,
) {
  const {
    id,
    visible,
    fontSize,
    demoOutput,
    setError,
    reportError,
    clearError,
    terminal,
    webgl,
    appearance,
    dark,
    fontFamily,
    renderer,
    requestFit,
    zoom,
    shown,
    focusRequested,
  } = view;
  const { keyword } = recording;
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
  }, [terminal, setError, id, visible, appearance.terminalCopyOnSelect, demoOutput]);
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
  }, [terminal, webgl, shown, clearError, reportError, id, demoOutput, renderer]);
  useEffect(() => {
    webgl.current?.setVisible(visible);
  }, [webgl, id, demoOutput, visible, renderer]);
  useEffect(() => {
    if (terminal.current)
      terminal.current.options.theme = terminalTheme(appearance.terminalPalette, dark);
  }, [terminal, id, dark, appearance.terminalPalette]);
  useEffect(() => {
    if (terminal.current && visible && appearance.terminalLogHighlight)
      return addLogHighlights(terminal.current, terminalTheme(appearance.terminalPalette, dark))
        .dispose;
  }, [terminal, id, visible, appearance.terminalLogHighlight, appearance.terminalPalette, dark]);
  useEffect(() => {
    if (terminal.current && visible && keyword)
      return addLogHighlights(
        terminal.current,
        terminalTheme(appearance.terminalPalette, dark),
        keyword,
      ).dispose;
  }, [terminal, id, visible, keyword, appearance.terminalPalette, dark]);
  useEffect(() => {
    const term = terminal.current;
    if (!term) return;
    if (term.options.fontFamily !== fontFamily) {
      term.options.fontFamily = fontFamily;
      requestFit.current?.();
    }
  }, [terminal, requestFit, id, fontFamily]);
  useEffect(() => {
    const term = terminal.current;
    if (!term) return;
    const size = Math.max(9, Math.min(36, fontSize + zoom));
    if (term.options.fontSize !== size) {
      term.options.fontSize = size;
      requestFit.current?.();
    }
  }, [terminal, requestFit, id, fontSize, zoom]);
  useLayoutEffect(() => {
    if (visible) {
      requestFit.current?.();
      if (focusRequested.current && !document.activeElement?.closest('[role=tablist]'))
        terminal.current?.focus();
    }
  }, [terminal, requestFit, focusRequested, id, visible]);
}
