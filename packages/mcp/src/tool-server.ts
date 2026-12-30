import { McpServer } from "@modelcontextprotocol/server";
import { COMMAND_LIST, runCommand } from "@packages/core/commands";
import type { CoreContext } from "@packages/core/define-command";
import type { AppServices } from "./app-context";
import { APP_TOOLS } from "./app-tools";
import { INSTRUCTIONS } from "./help/help-tool";
import { textResult, valueResult } from "./tool-result";

export interface ToolServerOptions {
  context: CoreContext;
  /** Runs after an agent changed saved data. */
  onChange: () => void;
  services: AppServices;
  version: string;
}

// Dots are allowed in MCP, but many AI models refuse them in tool names.
const toolName = (commandName: string): string => commandName.replaceAll(".", "_");

const addCommands = (server: McpServer, { context, onChange }: ToolServerOptions): void => {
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
        return valueResult(result.value);
      },
    );
  }
};

const addAppTools = (
  server: McpServer,
  { context, onChange, services }: ToolServerOptions,
): void => {
  const app = { ...services, db: context.db };
  for (const { annotations, description, input, name, run } of APP_TOOLS) {
    server.registerTool(
      name,
      { annotations, description, inputSchema: input },
      async (toolInput: unknown) => {
        const result = await run(app, toolInput);
        if (!result.isError && !annotations.readOnlyHint) {
          onChange();
        }
        return result;
      },
    );
  }
};

/** Offers every command of the core and the work of the running app as tools. */
export const createToolServer = (options: ToolServerOptions): McpServer => {
  const server = new McpServer(
    { name: "storypilot", version: options.version },
    { instructions: INSTRUCTIONS },
  );
  addCommands(server, options);
  addAppTools(server, options);
  return server;
};
