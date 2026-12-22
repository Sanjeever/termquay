import { t as translate } from '../../i18n/index.ts';
import type { ShellSnapshot } from './shellCompletionProtocol.ts';

type Word = { from: number; to: number; value: string; operator?: boolean };
export type CommandCandidate = {
  label: string;
  text: string;
  kind: 'file' | 'directory';
};
export type CompletionContext = {
  from: number;
  to: number;
  prefix: string;
  directoriesOnly?: boolean;
  path?: { directory: string; prefix: string; displayPrefix: string; tilde: boolean };
  unsupported?: string;
};

function words(line: string): Word[] | null {
  const result: Word[] = [];
  let index = 0;
  while (index < line.length) {
    if (/\s/.test(line[index])) {
      index++;
      continue;
    }
    const from = index;
    if (/[|&;<>]/.test(line[index])) {
      const first = line[index++];
      if (line[index] === first) index++;
      result.push({ from, to: index, value: line.slice(from, index), operator: true });
      continue;
    }
    let value = '',
      quote = '';
    while (index < line.length) {
      const char = line[index];
      if (!quote && /[\s|&;<>]/.test(char)) break;
      if (
        (char === '`' && quote !== "'") ||
        (char === '$' && line[index + 1] === '(' && quote !== "'") ||
        (char === '#' && !quote && !value)
      )
        return null;
      if (!quote && (char === "'" || char === '"')) {
        quote = char;
        index++;
        continue;
      }
      if (quote && char === quote) {
        quote = '';
        index++;
        continue;
      }
      if (char === '\\' && quote !== "'") {
        if (quote === '"' && !/["$`\\\n]/.test(line[index + 1] || '')) {
          value += char;
          index++;
          continue;
        }
        index++;
        if (index < line.length) value += line[index++];
        continue;
      }
      value += char;
      index++;
    }
    result.push({ from, to: index, value });
  }
  return result;
}
function quoted(value: string) {
  return /^[a-zA-Z0-9_./:@%+,-]+$/.test(value) ? value : "'" + value.replace(/'/g, "'\\''") + "'";
}
function segment(line: string, cursor: number) {
  const all = words(line),
    before = words(line.slice(0, cursor));
  if (!all || !before) return null;
  const current = all.find((word) => !word.operator && word.from <= cursor && word.to >= cursor);
  const previous = before.filter(
    (word) => word.to <= cursor && (!current || word.from < current.from),
  );
  let boundary = -1;
  for (let i = 0; i < previous.length; i++)
    if (previous[i].operator && !/[<>]/.test(previous[i].value)) boundary = i;
  return {
    current,
    previous: previous.slice(boundary + 1),
    prefix: current ? words(line.slice(current.from, cursor))?.[0]?.value || '' : '',
  };
}
export function commandContext(snapshot: ShellSnapshot): CompletionContext {
  const { line, cursor, directory, home } = snapshot;
  const part = segment(line, cursor);
  if (!part)
    return {
      from: cursor,
      to: cursor,
      prefix: '',
      unsupported: translate('terminal:useTheShellSNativeCompletionHere'),
    };
  const { current, previous, prefix } = part;
  const from = current?.from ?? cursor,
    to = current?.to ?? cursor;
  const context: CompletionContext = {
    from,
    to,
    prefix,
    directoriesOnly: previous[0]?.value === 'cd',
  };
  if ((!previous.length && !prefix.includes('/')) || prefix.startsWith('-')) {
    context.unsupported = translate('terminal:useTheShellSNativeCompletionHere');
    return context;
  }
  // oxlint-disable-next-line eslint/no-control-regex -- Shell protocol parsing intentionally matches or rejects C0 and DEL bytes.
  if (/[\x00-\x1f\x7f$*?[\]{}]/.test(prefix)) return context;
  const slash = prefix.lastIndexOf('/'),
    displayPrefix = slash < 0 ? '' : prefix.slice(0, slash + 1);
  const tilde = line[from] === '~' && prefix.startsWith('~/');
  if (prefix.startsWith('~') && !tilde) return context;
  let path = displayPrefix;
  if (tilde) path = home + displayPrefix.slice(1);
  if (!path.startsWith('/')) path = directory + '/' + path;
  context.path = { directory: path, prefix: prefix.slice(slash + 1), displayPrefix, tilde };
  return context;
}
export function pathCandidates(
  context: CompletionContext,
  entries: readonly { name: string; directory: boolean }[],
): CommandCandidate[] {
  if (!context.path) return [];
  return entries.map((entry) => {
    let value = context.path!.displayPrefix + entry.name + (entry.directory ? '/' : '');
    if (value.startsWith('-')) value = './' + value;
    const text = context.path!.tilde ? '~/' + quoted(value.slice(2)) : quoted(value);
    return {
      label: entry.name + (entry.directory ? '/' : ''),
      text: text + (entry.directory ? '' : ' '),
      kind: entry.directory ? 'directory' : 'file',
    };
  });
}
