import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

export interface ListedConnection {
  id: string;
  kind: string;
  name: string;
}

export interface ConnectionCheck {
  message: string;
  ok: boolean;
  reason?: string;
}

/** Read-only access to saved connections. Keys never leave the running app. */
export interface ConnectionAccess {
  list: () => ListedConnection[] | Promise<ListedConnection[]>;
  test: (id: string) => Promise<ConnectionCheck>;
}

const textResult = (text: string, isError: boolean) => ({
  content: [{ text, type: "text" as const }],
  isError,
});

const NO_ACCESS =
  "Connection tests work only while StoryPilot is open, because the keys stay in the app.";

/** Lists saved connections and tests one by id. Does not add, change or remove a service. */
export const registerConnectionTools = (
  server: McpServer,
  connections: ConnectionAccess | undefined,
): void => {
  server.registerTool(
    "connections_list",
    {
      annotations: { destructiveHint: false, openWorldHint: false, readOnlyHint: true },
      description:
        "Lists the saved and built-in connections that can be tested: id, name and kind. Never returns keys or secrets. Use an id with connections_test.",
      inputSchema: z.object({}),
    },
    async () => {
      if (!connections) {
        return textResult(NO_ACCESS, true);
      }
      return textResult(JSON.stringify(await connections.list()), false);
    },
  );
  server.registerTool(
    "connections_test",
    {
      annotations: { destructiveHint: false, openWorldHint: false, readOnlyHint: true },
      description:
        "Tests one saved or built-in connection by id, with a cheap read-only check. Does not save, add, change or remove anything, and does not accept a key, an address or a command. Call connections_list first for the ids. Command-line and plugin checks do not run the program.",
      inputSchema: z.object({
        id: z
          .string()
          .min(1)
          .describe("The id from connections_list, such as gemini, flow or a saved service id"),
      }),
    },
    async ({ id }) => {
      if (!connections) {
        return textResult(NO_ACCESS, true);
      }
      const result = await connections.test(id);
      return textResult(JSON.stringify(result), !result.ok);
    },
  );
};
