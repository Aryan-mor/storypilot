import type { z } from "zod";
import type { CommandEffect, CoreContext } from "./define-command";
import type { PictureMaker } from "./pictures/picture-maker";

/**
 * What a tool can use besides what every command can. A tool may read or write files and draw
 * pictures, which is why it is awaited and not only a command: those need no file or picture.
 */
export interface ToolContext extends CoreContext {
  /** Where the fonts for a rendered cover are kept. */
  fonts: string;
  /** Where pictures are saved. */
  folder: string;
  pictures: PictureMaker;
}

interface ToolParts<Input extends z.ZodType, Output> {
  /** Tells a person or an agent what the tool does. */
  description: string;
  effect: CommandEffect;
  input: Input;
  run: (context: ToolContext, input: z.output<Input>) => Promise<Output>;
}

/**
 * One thing the app can do that needs a file or a picture. The UI calls it through its own IPC
 * channel, and an agent through MCP, with the same input check as a command.
 */
export const defineTool = <Input extends z.ZodType, Output>({
  description,
  effect,
  input,
  run,
}: ToolParts<Input, Output>) => ({
  description,
  effect,
  input,
  run: (context: ToolContext, rawInput: unknown): Promise<Output> =>
    run(context, input.parse(rawInput)),
});
