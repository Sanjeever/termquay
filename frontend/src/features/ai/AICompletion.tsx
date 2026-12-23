import {
  useEffect,
  useLayoutEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from 'react';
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
  /** Resource commands insert an editable invocation without sending it. */
  insert?: string;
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
  const trigger = useRef<{ symbol: string; start: number }>();
  const pendingFocus = useRef<{ context: boolean; position: number }>();
  // Apply the caret before a subsequent keystroke can change the selection.
  useLayoutEffect(() => {
    const pending = pendingFocus.current;
    if (!pending) return;
    pendingFocus.current = undefined;
    const field = pending.context
      ? input.current?.form?.querySelector<HTMLInputElement>('.ai-context-controls input')
      : null;
    if (field) field.focus();
    else {
      input.current?.focus();
      input.current?.setSelectionRange(pending.position, pending.position);
    }
  });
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
    trigger.current = undefined;
    setRange(undefined);
    setIndex(0);
  }
  function show(symbol: '/' | '@' | '/skills ') {
    const end = symbol === '@' ? (input.current?.selectionEnd ?? text.length) : 0;
    trigger.current = { symbol, start: end };
    setRange({ token: symbol, start: end, end });
    setIndex(0);
    input.current?.focus();
    input.current?.setSelectionRange(end, end);
  }
  function update(target: HTMLTextAreaElement) {
    const manual = trigger.current;
    if (
      manual &&
      target.selectionEnd >= manual.start &&
      target.selectionStart === target.selectionEnd
    ) {
      const typed = target.value.slice(manual.start, target.selectionEnd);
      if (!/\s/u.test(typed)) {
        setRange({ token: manual.symbol + typed, start: manual.start, end: target.selectionEnd });
        setIndex(0);
        return;
      }
    }
    trigger.current = undefined;
    setRange(
      enabled && target.selectionStart === target.selectionEnd
        ? completionAt(target.value, target.selectionEnd)
        : undefined,
    );
    setIndex(0);
  }
  function choose(option: Completion) {
    if (!range) return;
    const prefix = option.insert ?? (option.options ? option.label + ' ' : '');
    const suffix = text.slice(range.end);
    const next =
      text.slice(0, range.start) +
      prefix +
      (option.insert ? suffix.replace(/^\/(skill|prompt):\S+\s*/u, '') : suffix);
    setText(next);
    close();
    if (option.options) setRange({ token: prefix, start: 0, end: prefix.length });
    option.choose?.();
    if (!option.choose || context || group) {
      pendingFocus.current = { context: !!context, position: range.start + prefix.length };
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
            key={option.label + '-' + i}
            title={option.detail}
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
