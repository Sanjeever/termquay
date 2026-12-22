import { t as translate, currentLocale } from '../../i18n/index.ts';
import { useMessageState } from '../../i18n/useMessageState.ts';
import { useTranslation } from 'react-i18next';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Compartment, EditorState, StateEffect, StateField, Transaction } from '@codemirror/state';
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
} from '@codemirror/view';
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
  undoDepth,
  redoDepth,
  invertedEffects,
} from '@codemirror/commands';
import {
  searchKeymap,
  highlightSelectionMatches,
  openSearchPanel,
  closeSearchPanel,
  searchPanelOpen,
  getSearchQuery,
  setSearchQuery,
} from '@codemirror/search';
import { bracketMatching, foldGutter, indentOnInput } from '@codemirror/language';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { diagnosticCount, setDiagnostics } from '@codemirror/lint';
import { showMinimap } from '@replit/codemirror-minimap';
import { detectEditorLanguage, loadEditorLanguage, type EditorLanguageID } from './editorLanguage';
import { editorIntelligence, startCompletion } from './editorIntelligence';
import { eventShortcut } from '../../lib/shortcuts';
import { useAppearance } from '../settings/AppearanceProvider';
import { editorTheme } from './editorTheme';
import { type EditorFormat } from './editorFormat';
const changeFormat = StateEffect.define<EditorFormat>();
const formatState = StateField.define<EditorFormat>({
  create: () => ({ encoding: 'UTF-8', line_ending: 'LF', bom: false }),
  update: (value, transaction) =>
    transaction.effects.reduce(
      (current, effect) => (effect.is(changeFormat) ? effect.value : current),
      value,
    ),
  provide: (field) => [
    EditorState.readOnly.from(field, (value) => value.line_ending === 'mixed'),
    EditorView.editable.from(field, (value) => value.line_ending !== 'mixed'),
  ],
});

export default function useCodeEditor({
  path,
  content,
  format,
  visible,
  saving,
  dirty,
  reloadEpoch = 0,
  onChange,
  onSave,
  onReload,
  onDownload,
  onHistory,
  onSaveAndValidate,
  focusOnShow = true,
  jumpTo,
  demo = false,
  completionShortcut = 'Alt+Slash',
}: {
  path: string;
  content: string;
  format: EditorFormat;
  visible: boolean;
  saving: boolean;
  dirty: boolean;
  reloadEpoch?: number;
  onChange(value: string, format: EditorFormat): void;
  onSave(): void;
  onReload(encoding: string): void;
  onDownload(): void;
  focusOnShow?: boolean;
  jumpTo?: { line: number; sequence: number };
  demo?: boolean;
  completionShortcut?: string;
  onHistory?(): void;
  onSaveAndValidate?(): void;
}) {
  useTranslation();
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView>();
  const { appearance, dark } = useAppearance();
  const locale = currentLocale();
  const localization = useRef(new Compartment());
  const theme = useRef(new Compartment());
  const map = useRef(new Compartment());
  const wrapping = useRef(new Compartment());
  const language = useRef(new Compartment());
  const intelligence = useRef(new Compartment());
  const syncing = useRef(false);
  const mixedContent = useRef(content);
  function editorContent(state: EditorState) {
    const format = state.field(formatState);
    return format.line_ending === 'mixed'
      ? mixedContent.current
      : format.line_ending === 'CRLF'
        ? state.doc.toString().replace(/\n/g, '\r\n')
        : state.doc.toString();
  }
  const [position, setPosition] = useState({ line: 1, column: 1 });
  const [historyState, setHistoryState] = useState({ undo: 0, redo: 0 });
  const [fontSize, setFontSize] = useState(() =>
    Math.max(10, Math.min(24, Number(localStorage.getItem('termquay.editor.font-size')) || 14)),
  );
  const [minimap, setMinimap] = useState(
    () => localStorage.getItem('termquay.editor.minimap') !== 'false',
  );
  const [wrap, setWrap] = useState(false);
  const [wide, setWide] = useState(false);
  const [error, setError] = useMessageState('');
  const [languageOverride, setLanguageOverride] = useState<EditorLanguageID | 'auto'>('auto');
  const [languageError, setLanguageError] = useMessageState('');
  const [diagnosticError, setDiagnosticError] = useMessageState('');
  const [problems, setProblems] = useState(0);
  const [languageEpoch, setLanguageEpoch] = useState(0);
  const [diagnosticEpoch, setDiagnosticEpoch] = useState(0);
  const mode = languageOverride === 'auto' ? detectEditorLanguage(path, content) : languageOverride;
  const callbacks = useRef({ onChange, onSave, completionShortcut });
  callbacks.current = { onChange, onSave, completionShortcut };
  const localizedEditor = useCallback(() => {
    return [
      EditorState.phrases.of({
        Find: translate('files:find'),
        Replace: translate('files:replace'),
        next: translate('files:next'),
        previous: translate('files:previous'),
        all: translate('files:all'),
        'match case': translate('files:matchCase'),
        regexp: translate('files:regexp'),
        'by word': translate('files:byWord'),
        replace: translate('files:replace'),
        'replace all': translate('files:replaceAll'),
        close: translate('files:close'),
        'current match': translate('files:currentMatch'),
        'on line': translate('files:onLine'),
        'Go to line': translate('files:cmGoToLine'),
        go: translate('files:cmGo'),
        'replaced $ matches': translate('files:cmReplacedMatches'),
        'replaced match on line $': translate('files:cmReplacedMatchLine'),
        Completions: translate('files:cmCompletions'),
        'folded code': translate('files:cmFoldedCode'),
        to: translate('files:cmTo'),
        unfold: translate('files:cmUnfold'),
        'Folded lines': translate('files:cmFoldedLines'),
        'Unfolded lines': translate('files:cmUnfoldedLines'),
        'Fold line': translate('files:cmFoldLine'),
        'Unfold line': translate('files:cmUnfoldLine'),
        Diagnostics: translate('files:cmDiagnostics'),
        'No diagnostics': translate('files:cmNoDiagnostics'),
        'Control character': translate('files:cmControlCharacter'),
      }),
      EditorView.contentAttributes.of({
        'aria-label': translate('files:edit', { value1: path }),
        spellcheck: 'false',
      }),
    ];
  }, [path]);
  useEffect(() => {
    const editor = view.current;
    if (!editor) return;
    const searchOpen = searchPanelOpen(editor.state);
    const query = searchOpen ? getSearchQuery(editor.state) : undefined;
    const focused = document.activeElement as HTMLElement | null;
    const restoreFocus = focused && !editor.dom.contains(focused);
    if (searchOpen) closeSearchPanel(editor);
    editor.dispatch({ effects: localization.current.reconfigure(localizedEditor()) });
    if (searchOpen) {
      openSearchPanel(editor);
      if (query) editor.dispatch({ effects: setSearchQuery.of(query) });
      if (restoreFocus) focused.focus({ preventScroll: true });
    }
  }, [locale, path, reloadEpoch, localizedEditor]);
  /* oxlint-disable react/exhaustive-deps -- Document identity or explicit reload owns the editor; content, format, locale and theme are synchronized without destroying history. */
  useEffect(() => {
    const editor = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: content,
        extensions: [
          formatState.init(() => format),
          lineNumbers(),
          history(),
          drawSelection(),
          highlightActiveLine(),
          highlightActiveLineGutter(),
          bracketMatching(),
          closeBrackets(),
          foldGutter(),
          indentOnInput(),
          highlightSelectionMatches(),
          language.current.of([]),
          intelligence.current.of([]),
          EditorView.domEventHandlers({
            keydown(event, editor) {
              if (
                !editor.composing &&
                !event.isComposing &&
                callbacks.current.completionShortcut &&
                eventShortcut(event) === callbacks.current.completionShortcut &&
                !editor.state.facet(EditorState.readOnly)
              ) {
                event.preventDefault();
                startCompletion(editor);
                return true;
              }
              return false;
            },
          }),
          invertedEffects.of((transaction) =>
            transaction.effects.some((effect) => effect.is(changeFormat))
              ? [changeFormat.of(transaction.startState.field(formatState))]
              : [],
          ),
          keymap.of([
            {
              key: 'Mod-s',
              run: () => {
                callbacks.current.onSave();
                return true;
              },
            },
            ...closeBracketsKeymap,
            ...defaultKeymap,
            ...historyKeymap,
            ...searchKeymap,
            indentWithTab,
          ]),
          localization.current.of(localizedEditor()),

          EditorView.updateListener.of((update) => {
            const changedFormat = update.transactions.some((transaction) =>
              transaction.effects.some((effect) => effect.is(changeFormat)),
            );
            if ((update.docChanged || changedFormat) && !syncing.current)
              callbacks.current.onChange(
                editorContent(update.state),
                update.state.field(formatState),
              );
            if (update.docChanged || update.selectionSet) {
              const head = update.state.selection.main.head;
              const line = update.state.doc.lineAt(head);
              setPosition({ line: line.number, column: head - line.from + 1 });
            }
            setHistoryState((previous) => {
              const next = { undo: undoDepth(update.state), redo: redoDepth(update.state) };
              return next.undo === previous.undo && next.redo === previous.redo ? previous : next;
            });
            setProblems(diagnosticCount(update.state));
          }),
          theme.current.of(editorTheme(dark)),
          map.current.of([]),
          wrapping.current.of([]),
        ],
      }),
    });
    view.current = editor;
    setHistoryState({ undo: 0, redo: 0 });
    return () => {
      editor.destroy();
      view.current = undefined;
    };
  }, [path, reloadEpoch]);
  /* oxlint-enable react/exhaustive-deps */
  useEffect(() => {
    const editor = view.current;
    if (!editor) return;
    let ended = false;
    setLanguageError('');
    void loadEditorLanguage(mode)
      .then((extension) => {
        if (!ended && view.current === editor)
          editor.dispatch({ effects: language.current.reconfigure(extension) });
      })
      .catch((error) => {
        if (!ended) setLanguageError(error);
      });
    return () => {
      ended = true;
    };
  }, [mode, path, reloadEpoch, languageEpoch, setLanguageError]);
  useEffect(() => {
    const editor = view.current;
    if (!editor) return;
    setDiagnosticError('');
    if (diagnosticCount(editor.state)) editor.dispatch(setDiagnostics(editor.state, []));
    editor.dispatch({
      effects: intelligence.current.reconfigure(
        editorIntelligence(mode, setDiagnosticError, visible),
      ),
    });
  }, [mode, visible, path, reloadEpoch, diagnosticEpoch, locale, setDiagnosticError]);
  useEffect(() => {
    view.current?.dispatch({ effects: theme.current.reconfigure(editorTheme(dark)) });
    view.current?.requestMeasure();
  }, [dark, appearance.monoFont, appearance.customMonoFont, path, reloadEpoch]);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWide(entry.contentRect.width >= 600));
    observer.observe(host.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    view.current?.dispatch({
      effects: map.current.reconfigure(
        visible && wide && minimap
          ? showMinimap.of({
              create: () => ({ dom: document.createElement('div') }),
              displayText: 'blocks',
              showOverlay: 'always',
            })
          : [],
      ),
    });
  }, [visible, wide, minimap, reloadEpoch]);
  useEffect(() => {
    view.current?.dispatch({
      effects: wrapping.current.reconfigure(wrap ? EditorView.lineWrapping : []),
    });
  }, [wrap, reloadEpoch]);
  /* oxlint-disable react/exhaustive-deps -- The three serialized format fields define equality; a new format object alone must not resynchronize the editor. */
  useEffect(() => {
    const editor = view.current;
    if (
      !editor ||
      (editorContent(editor.state) === content &&
        JSON.stringify(editor.state.field(formatState)) === JSON.stringify(format))
    )
      return;
    if (format.line_ending === 'mixed') mixedContent.current = content;
    syncing.current = true;
    try {
      editor.dispatch({
        changes: { from: 0, to: editor.state.doc.length, insert: content },
        effects: changeFormat.of(format),
        annotations: Transaction.addToHistory.of(false),
      });
    } finally {
      syncing.current = false;
    }
  }, [content, format.encoding, format.line_ending, format.bom]);
  /* oxlint-enable react/exhaustive-deps */
  const focusWhenShown = useRef(focusOnShow);
  focusWhenShown.current = focusOnShow;
  useEffect(() => {
    if (visible) {
      view.current?.requestMeasure();
      if (focusWhenShown.current && !document.activeElement?.closest('[role=tablist]')) {
        view.current?.focus();
      }
    }
  }, [visible]);
  const jumpLine = jumpTo?.line;
  const jumpSequence = jumpTo?.sequence;
  useEffect(() => {
    const editor = view.current;
    if (!editor || !visible || jumpLine === undefined) return;
    const line = editor.state.doc.line(Math.max(1, Math.min(editor.state.doc.lines, jumpLine)));
    editor.dispatch({
      selection: { anchor: line.from },
      effects: EditorView.scrollIntoView(line.from, { y: 'center' }),
    });
    editor.focus();
  }, [jumpLine, jumpSequence, visible, reloadEpoch]);
  function updateFormat(value: Partial<EditorFormat>) {
    const editor = view.current;
    if (editor) {
      const next = { ...editor.state.field(formatState), ...value };
      if (JSON.stringify(next) === JSON.stringify(editor.state.field(formatState))) return;
      editor.dispatch({
        effects: changeFormat.of(next),
        annotations: Transaction.userEvent.of('input.format'),
      });
      editor.focus();
    }
  }
  function preference(key: string, value: string, apply: () => void) {
    try {
      if (!demo) localStorage.setItem(key, value);
      apply();
      setError('');
    } catch (e) {
      setError(e);
    }
  }
  return {
    path,
    format,
    saving,
    dirty,
    onSave,
    onReload,
    onDownload,
    onHistory,
    onSaveAndValidate,
    demo,
    completionShortcut,
    host,
    view,
    position,
    historyState,
    fontSize,
    setFontSize,
    minimap,
    setMinimap,
    wrap,
    setWrap,
    error,
    setError,
    languageOverride,
    setLanguageOverride,
    languageError,
    diagnosticError,
    problems,
    setLanguageEpoch,
    setDiagnosticEpoch,
    mode,
    updateFormat,
    preference,
  };
}
