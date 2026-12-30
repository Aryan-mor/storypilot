import { redactSecrets } from "./connection-redact";
import { failed, TEST_TIMEOUT_MS, type ConnectionTestResult } from "./connection-result";

const LOCAL_HOSTS: readonly string[] = ["localhost", "127.0.0.1", "[::1]"];
const AUTH_STATUSES: readonly number[] = [401, 403];
const QUOTA_STATUSES: readonly number[] = [402, 429];
const NETWORK_CODES: readonly string[] = [
  "ECONNREFUSED",
  "ECONNRESET",
  "ENOTFOUND",
  "EAI_AGAIN",
  "ENETUNREACH",
];
const MAX_SNIPPET = 180;
const AUTH_HINT =
  /api[_-]?key[_-]?(invalid|expired)|invalid[_-]?api[_-]?key|incorrect[_-]?api[_-]?key|api key not valid|invalid api key|incorrect api key|(api )?key.{0,24}expired|expired.{0,24}((api )?key|token)|unauthenticated|invalid_grant|authentication[_-]?error/i;
const QUOTA_HINT = /insufficient[_-]?quota|quota|billing|resource[_-]?exhausted|rate[_-]?limit/i;
const NETWORK_HINT = /ENOTFOUND|EAI_AGAIN|ENETUNREACH|ECONNREFUSED|ECONNRESET|getaddrinfo|network/i;

const isLocalUrl = (url: string): boolean => {
  try {
    return LOCAL_HOSTS.includes(new URL(url).hostname);
  } catch {
    return false;
  }
};

const errorCode = (error: unknown): string | undefined => {
  if (!error || typeof error !== "object") {
    return undefined;
  }
  if ("code" in error && typeof error.code === "string") {
    return error.code;
  }
  if ("cause" in error) {
    return errorCode(error.cause);
  }
  return undefined;
};

const isTimeout = (error: unknown): boolean => {
  if (!error || typeof error !== "object") {
    return false;
  }
  if ("name" in error && (error.name === "TimeoutError" || error.name === "AbortError")) {
    return true;
  }
  return "cause" in error ? isTimeout(error.cause) : false;
};

const snippetOf = (text: string, secrets: readonly string[]): string =>
  redactSecrets(text.replaceAll(/\s+/g, " ").trim(), secrets).slice(0, MAX_SNIPPET);

const looksLikeJson = (text: string): boolean => {
  const trimmed = text.trim();
  return trimmed.startsWith("{") || trimmed.startsWith("[");
};

const parsedJson = (text: string): unknown => {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
};

const textsOf = (value: unknown, into: string[]): void => {
  if (typeof value === "string" || typeof value === "number") {
    into.push(String(value));
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      textsOf(item, into);
    }
    return;
  }
  if (isRecord(value)) {
    for (const item of Object.values(value)) {
      textsOf(item, into);
    }
  }
};

const hintsOf = (body: string): string => {
  const parsed = parsedJson(body);
  if (parsed === undefined) {
    return body;
  }
  const texts: string[] = [];
  textsOf(parsed, texts);
  return texts.join(" ");
};

const messageOf = (value: unknown): string | undefined => {
  if (typeof value === "string" && value.trim()) {
    return value.trim();
  }
  if (!isRecord(value)) {
    return undefined;
  }
  if (typeof value.message === "string" && value.message.trim()) {
    return value.message.trim();
  }
  if ("error" in value) {
    return messageOf(value.error);
  }
  return undefined;
};

/** A short sentence from an error body. JSON without a message is left out. */
const readableDetail = (body: string, secrets: readonly string[]): string => {
  const parsed = parsedJson(body);
  if (parsed !== undefined) {
    const message = messageOf(parsed);
    return message ? snippetOf(message, secrets) : "";
  }
  return looksLikeJson(body) ? "" : snippetOf(body, secrets);
};

const withDetail = (lead: string, detail: string): string => (detail ? `${lead} ${detail}` : lead);

/** Turns a failed `fetch` into a result that never contains a secret. */
export const resultFromNetworkError = (
  error: unknown,
  url: string,
  secrets: readonly string[],
): ConnectionTestResult => {
  if (isTimeout(error)) {
    return failed("timeout", "The service did not answer in time.");
  }
  const code = errorCode(error);
  if (code === "ECONNREFUSED" || code === "ECONNRESET") {
    return isLocalUrl(url)
      ? failed("notRunning", "Nothing is listening at that address. Is the local service running?")
      : failed("network", "The service could not be reached.");
  }
  if (code === "ENOTFOUND" || code === "EAI_AGAIN" || code === "ENETUNREACH") {
    return failed("network", "There is no network connection to the service.");
  }
  const detail = error instanceof Error ? snippetOf(error.message, secrets) : "";
  return failed(
    "network",
    detail ? `The service could not be reached. ${detail}` : "The service could not be reached.",
  );
};

const isKnownNetworkError = (error: unknown): boolean => {
  if (isTimeout(error)) {
    return true;
  }
  const code = errorCode(error);
  if (code !== undefined && NETWORK_CODES.includes(code)) {
    return true;
  }
  const message = error instanceof Error ? error.message : "";
  return NETWORK_HINT.test(message);
};

/** A timeout or a missing network, or undefined when the failure is something else. */
export const knownNetworkFailure = (
  error: unknown,
  url: string,
  secrets: readonly string[],
): ConnectionTestResult | undefined =>
  isKnownNetworkError(error) ? resultFromNetworkError(error, url, secrets) : undefined;

const messageForStatus = (
  status: number,
  body: string,
  secrets: readonly string[],
): ConnectionTestResult => {
  const hints = hintsOf(body);
  const detail = readableDetail(body, secrets);
  if (AUTH_HINT.test(hints)) {
    return failed(
      "auth",
      withDetail("The key was refused, or it does not have permission.", detail),
    );
  }
  if (QUOTA_HINT.test(hints)) {
    return failed(
      "quota",
      withDetail("The service refused because of a quota, a rate limit or billing.", detail),
    );
  }
  if (AUTH_STATUSES.includes(status)) {
    return failed(
      "auth",
      withDetail("The key was refused, or it does not have permission.", detail),
    );
  }
  if (QUOTA_STATUSES.includes(status)) {
    return failed(
      "quota",
      withDetail("The service refused because of a quota, a rate limit or billing.", detail),
    );
  }
  if (status === 404) {
    return failed("config", "The address did not have the expected check. Look at the address.");
  }
  return failed("unexpected", withDetail(`The service answered ${String(status)}.`, detail));
};

export interface TestRequest {
  headers?: Record<string, string>;
  secrets: readonly string[];
  url: string;
}

/** A read-only GET with a timeout. Redirects are refused so a key cannot follow them. */
export const getForTest = async ({
  headers,
  secrets,
  url,
}: TestRequest): Promise<ConnectionTestResult | { body: unknown; fetched: true }> => {
  let response: Response;
  try {
    response = await fetch(url, {
      headers,
      method: "GET",
      redirect: "error",
      signal: AbortSignal.timeout(TEST_TIMEOUT_MS),
    });
  } catch (error) {
    return resultFromNetworkError(error, url, secrets);
  }
  const text = await response.text().catch(() => "");
  if (!response.ok) {
    return messageForStatus(response.status, text, secrets);
  }
  try {
    return { body: JSON.parse(text) as unknown, fetched: true };
  } catch {
    return failed("unexpected", "The service gave an answer that StoryPilot cannot read.");
  }
};

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;
