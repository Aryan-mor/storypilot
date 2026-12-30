/** Why a connection test failed. The UI and MCP show `message`, never a secret. */
export const CONNECTION_FAIL_REASONS = [
  "auth",
  "network",
  "timeout",
  "quota",
  "notRunning",
  "config",
  "unexpected",
] as const;
export type ConnectionFailReason = (typeof CONNECTION_FAIL_REASONS)[number];

export type ConnectionTestResult =
  { message: string; ok: true } | { message: string; ok: false; reason: ConnectionFailReason };

export const TEST_TIMEOUT_MS = 15_000;

export const succeeded = (message: string): ConnectionTestResult => ({ message, ok: true });

export const failed = (reason: ConnectionFailReason, message: string): ConnectionTestResult => ({
  message,
  ok: false,
  reason,
});
