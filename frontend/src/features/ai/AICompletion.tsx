import { useEffect, useId, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { t } from '../../i18n';
import { contextSources } from './AIContext';
import type { Draft } from '../files/fileDrafts';

export type Completion = {
  /** Text shown and matched alongside the description. */
  label: string;
  /** Localized action or resource description. */
  detail: string;
  /** Related options, such as saved deployments. */
  options?: Completion[];
  /** Apply a local action after removing the trigger from the draft. */
  choose?: () => void;
};

export function completionAt(text: string, end: number) {
  const before = text.slice(0, end);
  const mention = /(?:^|\s)(@[^\s@]*)$/u.exec(before);
  if (mention) return { start: end - mention[1].length, end, token: mention[1] };
  if (/^\/[^\s]*(?: [^\n]*)?$/u.test(before)) return { start: 0, end, token: before };
}

export function useAICompletion(
  input: RefObject<HTMLTextAreaElement | null>,
  text: string,
  setText: (text: string) => void,
  commands: Completion[],
  drafts: Draft[],
  attach: (source: string) => void,
  enabled: boolean,
) {
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState<ReturnType<typeof completionAt>>();
  const [index, setIndex] = useState(0);
  const token = enabled ? range?.token : undefined;
  const context = token?.startsWith('@');
  let options: Completion[] = [];
  if (token && context) {
    options = [
      ...Object.entries(contextSources()).map(([source, [label]]) => ({
        label,
        detail: source,
        choose: () => attach(source),
      })),
      ...drafts
        .filter((draft) => !draft.sudo)
        .map((draft) => ({
          label: draft.path,
          detail: t('ai:draft'),
          choose: () => attach('draft:' + draft.path),
        })),
    ];
  } else if (token) {
    options = commands;
  }
  const group = token?.includes(' ')
    ? commands.find((command) => token.startsWith(command.label + ' '))
    : undefined;
  const query =
    (group ? token?.slice(group.label.length + 1) : token?.slice(1))?.toLowerCase() ?? '';
  const matches = (group?.options ?? (token?.includes(' ') ? [] : options)).filter((option) =>
    (option.label + ' ' + option.detail).toLowerCase().includes(query),
  );
  const selected = index < matches.length ? index : 0;
  const open = !!matches.length;
  useEffect(() => {
    if (open) list.current?.children[selected]?.scrollIntoView({ block: 'nearest' });
  }, [open, selected, token]);
  function close() {
    setRange(undefined);
    setIndex(0);
  }
  function show(symbol: '/' | '@') {
    const end = symbol === '/' ? 0 : (input.current?.selectionEnd ?? text.length);
    setRange({ token: symbol, start: end, end });
    setIndex(0);
    input.current?.focus();
  }
  function update(target: HTMLTextAreaElement) {
    setRange(
      enabled && target.selectionStart === target.selectionEnd
        ? completionAt(target.value, target.selectionEnd)
        : undefined,
    );
    setIndex(0);
  }
  function choose(option: Completion) {
    if (!range) return;
    const prefix = option.options ? option.label + ' ' : '';
    const next = text.slice(0, range.start) + prefix + text.slice(range.end);
    setText(next);
    close();
    if (option.options) setRange({ token: prefix, start: 0, end: prefix.length });
    option.choose?.();
    if (!option.choose || context) {
      requestAnimationFrame(() => {
        const field = context
          ? input.current?.form?.querySelector<HTMLInputElement>('.ai-context-controls input')
          : null;
        if (field) field.focus();
        else {
          input.current?.focus();
          const pos = range.start + prefix.length;
          input.current?.setSelectionRange(pos, pos);
        }
      });
    }
  }
  function handleKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (!open || event.nativeEvent.isComposing) return false;
    if (event.key === 'Escape') close();
    else if (event.key === 'ArrowDown' || event.key === 'ArrowUp')
      setIndex((selected + (event.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length);
    else if ((event.key === 'Tab' || event.key === 'Enter') && !event.shiftKey)
      choose(matches[selected]);
    else return false;
    event.preventDefault();
    event.stopPropagation();
    return true;
  }
  const label = context ? t('ai:source') : t('ai:commands');
  return {
    open,
    show,
    close,
    update,
    handleKey,
    controls: open ? id : undefined,
    active: open ? id + '-' + selected : undefined,
    menu: open && (
      <div id={id} role="listbox" aria-label={label} className="ai-completion" ref={list}>
        {matches.map((option, i) => (
          <button
            type="button"
            role="option"
            id={id + '-' + i}
            aria-selected={i === selected}
            tabIndex={-1}
            key={option.label}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => choose(option)}
          >
            <span>{option.label}</span>
            <small>{option.detail}</small>
          </button>
        ))}
      </div>
    ),
  };
}
