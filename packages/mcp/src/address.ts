import { APP_HOST } from "@packages/protocol/address";

export const MCP_PORT = 47_651;
export const MCP_PATH = "/mcp";
export const mcpUrl = (port: number): string => `http://${APP_HOST}:${port}${MCP_PATH}`;
