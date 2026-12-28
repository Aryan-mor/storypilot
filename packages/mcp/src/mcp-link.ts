import type { TokenStore } from "@packages/bridge/token";
import { toProblem } from "@packages/core/problem";
import { randomHex } from "@packages/protocol/proof";
import { serveMcp, type McpDoor } from "./serve";
import { setupText, type SetupKind } from "./setup-text";
import type { ToolServerOptions } from "./tool-server";

export type McpStatus = { problem: string; state: "unavailable" } | { state: "off" | "on" };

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
  let token = await store.read();
  let door: McpDoor | undefined;
  let problem = "";

  const status = (): McpStatus => {
    if (problem) {
      return { problem, state: "unavailable" };
    }
    return { state: door ? "on" : "off" };
  };

  const close = async (): Promise<void> => {
    await door?.close();
    door = undefined;
  };

  const createToken = async (): Promise<string> => {
    const created = randomHex();
    await store.write(created);
    return created;
  };

  const turnOn = async (): Promise<McpStatus> => {
    await close();
    try {
      token ??= await createToken();
      door = await serveMcp({ ...options, port, token });
      problem = "";
    } catch (error) {
      ({ problem } = toProblem(error));
    }
    return status();
  };

  const turnOff = async (): Promise<McpStatus> => {
    await close();
    await store.remove();
    token = undefined;
    problem = "";
    return status();
  };

  if (token) {
    await turnOn();
  }

  return {
    close,
    renewToken: async () => {
      await turnOff();
      return turnOn();
    },
    setup: (kind) => (door && token ? setupText(kind, door.port, token) : undefined),
    status,
    turnOff,
    turnOn,
  };
};
