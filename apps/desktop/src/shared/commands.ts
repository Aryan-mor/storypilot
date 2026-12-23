import type { CommandInput, CommandName, CommandResult } from "@packages/core/commands";

/** One channel for every command of the core, which checks the name and the input itself. */
export const RUN_COMMAND_CHANNEL = "command:run";

/** Tells the UI that someone else, such as an agent, changed saved data. */
export const DATA_CHANGED_CHANNEL = "data:changed";

export type RunCommand = <Name extends CommandName>(
  name: Name,
  input: CommandInput<Name>,
) => Promise<CommandResult<Name>>;
