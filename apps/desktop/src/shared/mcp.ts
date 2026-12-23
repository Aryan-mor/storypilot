import type { McpStatus } from "@packages/mcp/mcp-link";
import type { SetupKind } from "@packages/mcp/setup-text";

export type { McpStatus } from "@packages/mcp/mcp-link";
export type { SetupKind } from "@packages/mcp/setup-text";

export interface McpApi {
  /** Puts the setup on the clipboard, because it contains the token and the UI never sees that. */
  copySetup: (kind: SetupKind) => Promise<void>;
  read: () => Promise<McpStatus>;
  renewToken: () => Promise<McpStatus>;
  turnOff: () => Promise<McpStatus>;
  turnOn: () => Promise<McpStatus>;
}
