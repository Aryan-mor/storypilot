import type { CallToolResult } from "@modelcontextprotocol/server";
import type { Problem } from "@packages/core/problem";

export const textResult = (text: string, isError: boolean): CallToolResult => ({
  content: [{ text, type: "text" }],
  isError,
});

export const valueResult = (value: unknown): CallToolResult =>
  textResult(value === undefined ? "Done" : JSON.stringify(value), false);

export const isProblem = (value: unknown): value is Problem =>
  typeof value === "object" && value !== null && "ok" in value && value.ok === false;

/** For work of the core that only says whether it could be done. */
export const done = (result: Problem | { ok: true }): Problem | undefined =>
  result.ok ? undefined : result;

/** For work that goes on after the answer. */
export const started = (result: Problem | { ok: true }, statusTool: string) =>
  result.ok
    ? { next: `Call ${statusTool} until the work has ended`, started: true as const }
    : result;
