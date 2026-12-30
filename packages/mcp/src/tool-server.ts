import { McpServer, type CallToolResult } from "@modelcontextprotocol/server";
import type { z } from "zod";
import { COMMAND_LIST, runCommand } from "@packages/core/commands";
import type { CommandEffect } from "@packages/core/define-command";
import type { ToolContext } from "@packages/core/tool-command";
import { runTool, TOOL_LIST } from "@packages/core/tools";

export interface ToolServerOptions {
  context: ToolContext;
  /** Runs after an agent changed saved data. */
  onChange: () => void;
  version: string;
}

interface RegisteredTool {
  description: string;
  effect: CommandEffect;
  input: z.ZodType;
  name: string;
}

// Dots are allowed in MCP, but many AI models refuse them in tool names.
const toolName = (commandName: string): string => commandName.replaceAll(".", "_");

const toText = (value: unknown): string => (value === undefined ? "Done" : JSON.stringify(value));

const textResult = (text: string, isError: boolean): CallToolResult => ({
  content: [{ text, type: "text" }],
  isError,
});

const register = (
  server: McpServer,
  { description, effect, input, name }: RegisteredTool,
  run: (input: unknown) => Promise<{ ok: true; value: unknown } | { ok: false; problem: string }>,
  onChange: () => void,
): void => {
  server.registerTool(
    toolName(name),
    {
      annotations: {
        destructiveHint: effect === "delete",
        openWorldHint: false,
        readOnlyHint: effect === "read",
      },
      description,
      inputSchema: input,
    },
    async (toolInput: unknown) => {
      const result = await run(toolInput);
      if (!result.ok) {
        return textResult(result.problem, true);
      }
      if (effect !== "read") {
        onChange();
      }
      return textResult(toText(result.value), false);
    },
  );
};

/** Offers every command and every tool of the core as an MCP tool. */
export const createToolServer = ({ context, onChange, version }: ToolServerOptions): McpServer => {
  const server = new McpServer({ name: "storypilot", version });
  for (const info of COMMAND_LIST) {
    register(
      server,
      info,
      (input) => Promise.resolve(runCommand(context, info.name, input)),
      onChange,
    );
  }
  for (const info of TOOL_LIST) {
    register(server, info, (input) => runTool(context, info.name, input), onChange);
  }
  return server;
};
