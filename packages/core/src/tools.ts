import { z } from "zod";
import type { CommandEffect } from "./define-command";
import { EPISODE_COVER_TOOLS } from "./episode-covers/episode-cover-tools";
import { toProblem, type Problem } from "./problem";
import type { ToolContext } from "./tool-command";

const TOOLS = {
  ...EPISODE_COVER_TOOLS,
};

type Tools = typeof TOOLS;
export type ToolName = keyof Tools;
export type ToolInput<Name extends ToolName> = z.input<Tools[Name]["input"]>;
export type ToolOutput<Name extends ToolName> = Awaited<ReturnType<Tools[Name]["run"]>>;
export type ToolResult<Name extends ToolName> = Problem | { ok: true; value: ToolOutput<Name> };

interface ToolInfo {
  description: string;
  effect: CommandEffect;
  input: z.ZodType;
  name: string;
}

/** Every tool, for callers that offer all of them, such as MCP. */
export const TOOL_LIST: readonly ToolInfo[] = Object.entries(TOOLS).map(
  ([name, { description, effect, input }]) => ({ description, effect, input, name }),
);

const toolNameSchema = z
  .string()
  .refine((name): name is ToolName => Object.hasOwn(TOOLS, name), "Unknown tool");

/** Runs a tool for a caller that cannot be trusted to send the right name or input. */
export const runTool = async (
  context: ToolContext,
  name: unknown,
  input: unknown,
): Promise<ToolResult<ToolName>> => {
  try {
    return { ok: true, value: await TOOLS[toolNameSchema.parse(name)].run(context, input) };
  } catch (error) {
    return toProblem(error);
  }
};
