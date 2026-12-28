import { openKeyedDoor, type DoorStatus } from "@packages/bridge/keyed-door";
import type { TokenStore } from "@packages/bridge/token";
import { serveMcp } from "./serve";
import { setupText, type SetupKind } from "./setup-text";
import type { ToolServerOptions } from "./tool-server";

export type McpStatus = DoorStatus;

interface McpLinkOptions extends ToolServerOptions {
  port: number;
  store: TokenStore;
}

export interface McpLink {
  close: () => Promise<void>;
  /** Makes a new token, so agents with the old one are locked out. */
  renewToken: () => Promise<McpStatus>;
  /** What the user gives to an agent. Contains the token. Undefined while MCP is not on. */
  setup: (kind: SetupKind) => string | undefined;
  status: () => McpStatus;
  turnOff: () => Promise<McpStatus>;
  turnOn: () => Promise<McpStatus>;
}

/** Lets agents use the app. It is on when a token is saved, so it starts off. */
export const openMcpLink = async ({
  port,
  store,
  ...options
}: McpLinkOptions): Promise<McpLink> => {
  const { close, current, renewToken, status, turnOff, turnOn } = await openKeyedDoor(
    store,
    (token) => serveMcp({ ...options, port, token }),
  );

  return {
    close,
    renewToken,
    setup: (kind) => {
      const open = current();
      return open && setupText(kind, open.door.port, open.token);
    },
    status,
    turnOff,
    turnOn,
  };
};
