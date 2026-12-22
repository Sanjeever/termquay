import { posixDescriptions } from './posixCatalog';
import type { CommandArgument, Details } from './posixArguments';
import { fileCommands } from './posixFileCommands';
import { textCommands } from './posixTextCommands';
import { shellCommands } from './posixShellCommands';

export type { CommandArgument } from './posixArguments';
export type CommandOption = {
  name: string;
  description: string;
  argument?: CommandArgument;
  exclusive?: readonly string[];
};
export type PosixCommand = {
  name: string;
  description: string;
  synopsis: string;
  options: CommandOption[];
  operands: CommandArgument[];
  examples: readonly string[];
};
// Resolve localized descriptions and options when the user opens completion or help.
const details: Record<string, (() => Details) | undefined> = {
  ...fileCommands,
  ...textCommands,
  ...shellCommands,
};

export const posixCommands: PosixCommand[] = Object.entries(posixDescriptions).map(
  ([name, describe]) => ({
    name,
    get description() {
      return describe();
    },
    get synopsis() {
      return details[name]?.().synopsis || name;
    },
    get examples() {
      return details[name]?.().examples || [];
    },
    get operands() {
      return details[name]?.().operands || [];
    },
    get options() {
      return (
        details[name]?.().options?.map(([name, description, argument, exclusive]) => ({
          name,
          description,
          argument,
          exclusive,
        })) || []
      );
    },
  }),
);
export const detailedCommandCount = Object.keys(details).length;
export const commandByName = new Map(posixCommands.map((command) => [command.name, command]));
