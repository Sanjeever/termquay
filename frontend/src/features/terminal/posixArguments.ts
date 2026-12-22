import { t as translate } from '../../i18n/index.ts';
export type CommandArgument = {
  name: string;
  kind?: 'file' | 'directory' | 'value';
  values?: readonly (readonly [string, string])[];
};
type OptionRow = readonly [string, string, CommandArgument?, (readonly string[])?];
export type Details = {
  synopsis: string;
  options?: readonly OptionRow[];
  operands?: CommandArgument[];
  examples: readonly string[];
};
export const file: CommandArgument = {
  get name() {
    return translate('terminal:file');
  },
  kind: 'file',
};
export const directory: CommandArgument = {
  get name() {
    return translate('terminal:directory');
  },
  kind: 'directory',
};
export const count: CommandArgument = {
  get name() {
    return translate('terminal:count');
  },
  kind: 'value',
};
export const pattern: CommandArgument = {
  get name() {
    return translate('terminal:pattern');
  },
  kind: 'value',
};
export const logical = ['-L', '-P'];
export const overwrite = ['-f', '-i'];
