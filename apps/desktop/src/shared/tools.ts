import type { ToolInput, ToolName, ToolResult } from "@packages/core/tools";

/** One channel for every tool of the core, the same way `commands.ts` has one for commands. */
export const RUN_TOOL_CHANNEL = "tool:run";

export type RunTool = <Name extends ToolName>(
  name: Name,
  input: ToolInput<Name>,
) => Promise<ToolResult<Name>>;
