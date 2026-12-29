import { EditorView } from '@codemirror/view';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

export function editorTheme(dark: boolean) {
  return [
    EditorView.theme(
      {
        '&': {
          height: '100%',
          background: 'var(--color-background)',
          color: 'var(--color-text)',
          fontSize: 'var(--editor-font-size, 14px)',
        },
        '.cm-scroller': { fontFamily: 'var(--font-mono)', overflow: 'auto', lineHeight: '1.5' },
        '.cm-gutters': {
          background: 'var(--color-background)',
          color: 'var(--color-muted)',
          borderRight: 'none',
        },
        '.cm-activeLine': { background: 'var(--color-selection-muted)' },
        '.cm-activeLineGutter': {
          background: 'var(--color-selection-muted)',
          color: 'var(--color-text)',
        },
        '.cm-cursor': { borderLeftColor: 'var(--color-primary)' },
        '.cm-selectionBackground': { background: 'var(--color-selected) !important' },
        '.cm-panels': { background: 'var(--color-elevated)', color: 'var(--color-text)' },
        '.cm-selectionMatch': { background: 'var(--color-selected)' },
        '.cm-search': { padding: '6px 8px', fontFamily: 'var(--font-ui)', fontSize: '12px' },
        '.cm-search input, .cm-search button': {
          borderRadius: 'var(--radius)',
          padding: '3px 6px',
          background: 'var(--color-control)',
          border: '1px solid var(--color-border-strong)',
          color: 'var(--color-text)',
        },
        '.cm-search button:hover': { background: 'var(--color-hover)' },
        '.cm-content': { padding: '8px 0', caretColor: 'var(--color-primary)' },
        '.cm-line': { padding: '0 12px' },
        '.cm-foldGutter': { width: '14px' },
        '.cm-tooltip': {
          background: 'var(--color-elevated)',
          color: 'var(--color-text)',
          border: '1px solid var(--color-border-strong)',
          borderRadius: 'var(--radius-menu)',
        },
      },
      { dark },
    ),
    syntaxHighlighting(
      HighlightStyle.define([
        {
          tag: [tags.keyword, tags.heading],
          color: `var(--color-scheme-magenta, ${dark ? '#84b99f' : '#327967'})`,
        },
        {
          tag: [tags.propertyName, tags.attributeName],
          color: `var(--color-scheme-blue, ${dark ? '#a5bad2' : '#496899'})`,
        },
        { tag: [tags.string, tags.special(tags.string)], color: 'var(--color-success)' },
        { tag: [tags.number, tags.bool, tags.null], color: 'var(--color-warning)' },
        { tag: tags.comment, color: 'var(--color-muted)', fontStyle: 'italic' },
        {
          tag: [tags.function(tags.variableName), tags.labelName],
          color: dark ? '#ebcd91' : '#7d580a',
        },
        { tag: [tags.typeName, tags.className], color: dark ? '#82d9cc' : '#006d68' },
        { tag: [tags.operator, tags.punctuation], color: 'var(--color-text)' },
        { tag: tags.meta, color: dark ? '#d7ba7d' : '#795e26' },
        {
          tag: tags.invalid,
          color: dark ? '#ffaaaa' : '#a52131',
          textDecoration: 'underline wavy',
        },
      ]),
    ),
  ];
}
