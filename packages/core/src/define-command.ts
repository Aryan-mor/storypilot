import type { z } from "zod";
import type { Database } from "@packages/db/database";

/** What every command can use. */
export interface CoreContext {
  db: Database;
}

/** What a command does to saved data. An agent's app uses it to decide when to ask the user. */
export type CommandEffect = "delete" | "read" | "write";

interface CommandParts<Input extends z.ZodType, Output> {
  /** Tells a person or an agent what the command does. */
  description: string;
  effect: CommandEffect;
  input: Input;
  run: (context: CoreContext, input: z.output<Input>) => Output;
}

/** One thing the app can do. The UI and MCP call the same commands, and the input is always checked. */
export const defineCommand = <Input extends z.ZodType, Output>({
  description,
  effect,
  input,
  run,
}: CommandParts<Input, Output>) => ({
  description,
  effect,
  input,
  run: (context: CoreContext, rawInput: unknown): Output => run(context, input.parse(rawInput)),
});
