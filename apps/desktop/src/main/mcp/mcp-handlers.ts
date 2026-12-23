import { clipboard, ipcMain } from "electron";
import { z } from "zod";
import type { McpLink } from "@packages/mcp/mcp-link";
import { SETUP_KINDS } from "@packages/mcp/setup-text";
import {
  COPY_MCP_SETUP_CHANNEL,
  READ_MCP_CHANNEL,
  RENEW_MCP_TOKEN_CHANNEL,
  TURN_MCP_OFF_CHANNEL,
  TURN_MCP_ON_CHANNEL,
} from "../../shared/mcp-channels";

const setupKindSchema = z.enum(SETUP_KINDS);

export const registerMcpHandlers = (link: McpLink): void => {
  ipcMain.handle(READ_MCP_CHANNEL, link.status);
  ipcMain.handle(RENEW_MCP_TOKEN_CHANNEL, link.renewToken);
  ipcMain.handle(TURN_MCP_OFF_CHANNEL, link.turnOff);
  ipcMain.handle(TURN_MCP_ON_CHANNEL, link.turnOn);
  ipcMain.handle(COPY_MCP_SETUP_CHANNEL, async (_event, kind: unknown) => {
    const text = link.setup(setupKindSchema.parse(kind));
    if (text === undefined) {
      throw new Error("MCP is off");
    }
    await clipboard.writeText(text);
  });
};
