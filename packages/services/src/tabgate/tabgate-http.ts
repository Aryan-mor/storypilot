import type { z } from "zod";
import { errorSchema } from "./schemas";
import { TabgateError } from "./tabgate-error";
import { fromWire } from "./wire";

const TIMEOUT_MS = 10_000;

export interface TabgateConnection {
  address: string;
  /** Missing before the app is connected. */
  key?: string | undefined;
}

export interface TabgateCall {
  body?: string | undefined;
  headers?: Readonly<Record<string, string>> | undefined;
  method: "DELETE" | "GET" | "POST" | "PUT";
  path: string;
  signal?: AbortSignal | undefined;
  timeoutMs?: number | undefined;
}

/** Sends one request. A redirect is refused, so that the key cannot be sent elsewhere. */
export const callTabgate = async (
  { address, key }: TabgateConnection,
  { body, headers, method, path, signal, timeoutMs = TIMEOUT_MS }: TabgateCall,
): Promise<Response> => {
  const timeout = AbortSignal.timeout(timeoutMs);
  try {
    return await fetch(new URL(path, address), {
      body: body ?? null,
      headers: {
        ...headers,
        ...(body !== undefined && { "Content-Type": "application/json" }),
        ...(key !== undefined && { Authorization: `Bearer ${key}` }),
      },
      method,
      redirect: "error",
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
  } catch {
    signal?.throwIfAborted();
    throw new TabgateError("unreachable", "tabgate did not answer.");
  }
};

const readJson = async (response: Response): Promise<unknown> => {
  try {
    return fromWire(await response.json());
  } catch {
    return undefined;
  }
};

const notTabgate = (): TabgateError =>
  new TabgateError("bad_response", "The answer at tabgate's address is not tabgate's.");

/** The body of a reply. Throws tabgate's own error when it sent one. */
export const readReply = async <Schema extends z.ZodType>(
  response: Response,
  schema: Schema,
): Promise<z.output<Schema>> => {
  const body = await readJson(response);
  if (!response.ok) {
    const failed = errorSchema.safeParse(body);
    throw failed.success
      ? new TabgateError(failed.data.error.code, failed.data.error.message)
      : notTabgate();
  }
  const read = schema.safeParse(body);
  if (!read.success) {
    throw notTabgate();
  }
  return read.data;
};

export const askTabgate = async <Schema extends z.ZodType>(
  connection: TabgateConnection,
  call: TabgateCall,
  schema: Schema,
): Promise<z.output<Schema>> => readReply(await callTabgate(connection, call), schema);
