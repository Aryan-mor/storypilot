import { McpServer, type CallToolResult } from "@modelcontextprotocol/server";
import { COMMAND_LIST, runCommand } from "@packages/core/commands";
import type { CoreContext } from "@packages/core/define-command";
import { registerConnectionTools, type ConnectionAccess } from "./connection-tools";

export type { ConnectionAccess } from "./connection-tools";

export interface ToolServerOptions {
  /** Tests saved connections. Missing when the server has no access to the app's keys. */
  connections?: ConnectionAccess;
  context: CoreContext;
  /** Runs after an agent changed saved data. */
  onChange: () => void;
  version: string;
}

// Dots are allowed in MCP, but many AI models refuse them in tool names.
const toolName = (commandName: string): string => commandName.replaceAll(".", "_");

const toText = (value: unknown): string => (value === undefined ? "Done" : JSON.stringify(value));

const textResult = (text: string, isError: boolean): CallToolResult => ({
  content: [{ text, type: "text" }],
  isError,
});

/** Offers every command of the core as a tool, and the read-only connection tests. */
export const createToolServer = ({
  connections,
  context,
  onChange,
  version,
}: ToolServerOptions): McpServer => {
  const server = new McpServer({ name: "storypilot", version });
  for (const { description, effect, input, name } of COMMAND_LIST) {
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
      (toolInput: unknown) => {
        const result = runCommand(context, name, toolInput);
        if (!result.ok) {
          return textResult(result.problem, true);
        }
        if (effect !== "read") {
          onChange();
        }
        return textResult(toText(result.value), false);
      },
    );
  }
  registerConnectionTools(server, connections);
  return server;
};
