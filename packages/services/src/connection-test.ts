import { getForTest, isRecord, knownNetworkFailure } from "./connection-request";
import { failed, succeeded, type ConnectionTestResult } from "./connection-result";
import { baseUrlSchema } from "./fields";
import { findProgram } from "./find-program";
import { OPENROUTER_URL } from "./providers";
import { readServiceAccount } from "./service-account";
import { FLOW_SERVICE, GEMINI_SERVICE, SERVICE_TYPES, type ServiceType } from "./service-types";
import { vertexAccessToken } from "./vertex-token";

const GOOGLE_MODELS = "https://generativelanguage.googleapis.com/v1beta/models";
const OPENAI_MODELS = "https://api.openai.com/v1/models";
const OPENROUTER_KEY = `${OPENROUTER_URL}/key`;
const VERTEX_MODELS = "https://aiplatform.googleapis.com/v1/publishers/google/models?pageSize=1";
const POSTIZ_CLOUD = "https://api.postiz.com/public/v1";

/** Built-in Chrome services, plugins and Postiz, next to the saved service types. */
export const EXTRA_CONNECTION_KINDS = ["gemini", "flow", "plugin", "postiz"] as const;
export const CONNECTION_KINDS = [...SERVICE_TYPES, ...EXTRA_CONNECTION_KINDS] as const;
export type ConnectionKind = (typeof CONNECTION_KINDS)[number];

export type ChromeLinkState = "connected" | "offline" | "unavailable" | "unpaired";

export interface ConnectionTools {
  chromeState: () => ChromeLinkState;
  findProgram?: (command: string) => Promise<boolean>;
  pluginReady?: (pluginId: string) => Promise<boolean>;
  vertexToken?: (secret: string) => Promise<string | undefined>;
}

export interface ApiTarget {
  baseUrl?: string;
  kind: Exclude<ServiceType, "command">;
  secret: string;
}

export interface CommandTarget {
  command: string;
  kind: "command";
}

export interface PluginTarget {
  kind: "plugin";
  pluginId: string;
}

export interface ChromeTarget {
  kind: typeof FLOW_SERVICE | typeof GEMINI_SERVICE;
}

export interface PostizTarget {
  address: string;
  key: string;
  kind: "postiz";
}

export type ConnectionTarget =
  ApiTarget | ChromeTarget | CommandTarget | PluginTarget | PostizTarget;

/** A kind StoryPilot does not know. Tested only when it has an HTTP(S) address. */
export interface UnknownTarget {
  baseUrl?: string;
  kind: string;
  secret?: string;
}

export type TestableConnection = ConnectionTarget | UnknownTarget;

const KNOWN_KINDS: ReadonlySet<string> = new Set(CONNECTION_KINDS);
const GOOGLE_TOKEN = "https://oauth2.googleapis.com/token";

const missingKey = (): ConnectionTestResult => failed("config", "Enter an API key.");

const modelsListed = (body: unknown): boolean =>
  isRecord(body) && (Array.isArray(body.data) || Array.isArray(body.models));

const readableBody = (body: unknown): boolean =>
  modelsListed(body) || isRecord(body) || Array.isArray(body);

const testGoogle = async ({ secret }: ApiTarget): Promise<ConnectionTestResult> => {
  if (!secret.trim()) {
    return missingKey();
  }
  const result = await getForTest({
    headers: { "x-goog-api-key": secret },
    secrets: [secret],
    url: GOOGLE_MODELS,
  });
  if (!("fetched" in result)) {
    return result;
  }
  return modelsListed(result.body)
    ? succeeded("Google AI Studio accepted the key.")
    : failed("unexpected", "Google AI Studio gave an answer that StoryPilot cannot read.");
};

const testOpenAiStyle = async (
  url: string,
  secret: string,
  okMessage: string,
  needsKey: boolean,
): Promise<ConnectionTestResult> => {
  if (needsKey && !secret.trim()) {
    return missingKey();
  }
  const headers = secret.trim() ? { Authorization: `Bearer ${secret}` } : undefined;
  const result = await getForTest({ headers, secrets: secret.trim() ? [secret] : [], url });
  if (!("fetched" in result)) {
    return result;
  }
  return readableBody(result.body)
    ? succeeded(okMessage)
    : failed("unexpected", "The service gave an answer that StoryPilot cannot read.");
};

const testOpenAi = ({ secret }: ApiTarget): Promise<ConnectionTestResult> =>
  testOpenAiStyle(OPENAI_MODELS, secret, "OpenAI accepted the key.", true);

const addressProblem = (baseUrl: string | undefined): ConnectionTestResult | undefined => {
  if (!baseUrl?.trim()) {
    return failed("config", "Enter a full address.");
  }
  const parsed = baseUrlSchema.safeParse(baseUrl);
  return parsed.success
    ? undefined
    : failed("config", parsed.error.issues[0]?.message ?? "Enter a full address.");
};

const testCustom = ({ baseUrl, secret }: ApiTarget): Promise<ConnectionTestResult> => {
  const problem = addressProblem(baseUrl);
  if (problem) {
    return Promise.resolve(problem);
  }
  const address = baseUrl?.trim() ?? "";
  return testOpenAiStyle(
    `${address.replace(/\/+$/, "")}/models`,
    secret,
    "The service answered the model list.",
    false,
  );
};

const testUnknown = ({ baseUrl, secret }: UnknownTarget): Promise<ConnectionTestResult> => {
  if (!baseUrl?.trim()) {
    return Promise.resolve(failed("config", "This kind of connection cannot be tested."));
  }
  return testCustom({ baseUrl, kind: "custom", secret: secret ?? "" });
};

const testOpenRouter = async ({ secret }: ApiTarget): Promise<ConnectionTestResult> => {
  if (!secret.trim()) {
    return missingKey();
  }
  const result = await getForTest({
    headers: { Authorization: `Bearer ${secret}` },
    secrets: [secret],
    url: OPENROUTER_KEY,
  });
  if (!("fetched" in result)) {
    return result;
  }
  return isRecord(result.body)
    ? succeeded("OpenRouter accepted the key.")
    : failed("unexpected", "OpenRouter gave an answer that StoryPilot cannot read.");
};

const tokenFailure = (error: unknown, secret: string): ConnectionTestResult =>
  knownNetworkFailure(error, GOOGLE_TOKEN, [secret]) ??
  failed("auth", "The service account key was refused.");

const testVertex = async (
  { secret }: ApiTarget,
  tools: ConnectionTools,
): Promise<ConnectionTestResult> => {
  if (!readServiceAccount(secret)) {
    return failed("config", "Paste the whole JSON key file.");
  }
  let token: string | undefined;
  try {
    token = await (tools.vertexToken ?? vertexAccessToken)(secret);
  } catch (error) {
    return tokenFailure(error, secret);
  }
  if (!token) {
    return failed("auth", "The service account key was refused.");
  }
  const result = await getForTest({
    headers: { Authorization: `Bearer ${token}` },
    secrets: [secret, token],
    url: VERTEX_MODELS,
  });
  if (!("fetched" in result)) {
    return result;
  }
  return isRecord(result.body)
    ? succeeded("Google Vertex AI accepted the service account.")
    : failed("unexpected", "Google Vertex AI gave an answer that StoryPilot cannot read.");
};

const testCommand = async (
  { command }: CommandTarget,
  tools: ConnectionTools,
): Promise<ConnectionTestResult> => {
  if (!command.trim() || /[\r\n]/.test(command)) {
    return failed("config", "Enter a command on one line.");
  }
  const found = await (tools.findProgram ?? findProgram)(command);
  return found
    ? succeeded("The program was found. StoryPilot did not run the command.")
    : failed("notRunning", "The program was not found. Check the command.");
};

const testPlugin = async (
  { pluginId }: PluginTarget,
  tools: ConnectionTools,
): Promise<ConnectionTestResult> => {
  if (!tools.pluginReady) {
    return failed("unexpected", "StoryPilot cannot check plugins here.");
  }
  const ready = await tools.pluginReady(pluginId);
  return ready
    ? succeeded("The plugin files are in place. StoryPilot did not run the plugin.")
    : failed("config", "The plugin files are missing or cannot be read.");
};

const chromeSite = (kind: ChromeTarget["kind"]): string => {
  switch (kind) {
    case GEMINI_SERVICE: {
      return "Gemini";
    }
    case FLOW_SERVICE: {
      return "Google Flow";
    }
  }
};

const chromeMessage = (
  kind: ChromeTarget["kind"],
  state: ChromeLinkState,
): ConnectionTestResult => {
  const site = chromeSite(kind);
  switch (state) {
    case "connected": {
      return succeeded(`The Chrome extension is connected, so ${site} can be reached.`);
    }
    case "offline": {
      return failed(
        "notRunning",
        "The Chrome extension is not connected. Open Chrome with the extension.",
      );
    }
    case "unpaired": {
      return failed("notRunning", "The Chrome extension is not paired.");
    }
    case "unavailable": {
      return failed("notRunning", "StoryPilot cannot reach the Chrome extension.");
    }
  }
};

const testPostiz = async ({ address, key }: PostizTarget): Promise<ConnectionTestResult> => {
  if (!key.trim()) {
    return missingKey();
  }
  const base = address.trim() ? `${address.replace(/\/+$/, "")}/api/public/v1` : POSTIZ_CLOUD;
  const result = await getForTest({
    headers: { Authorization: key },
    secrets: [key],
    url: `${base}/integrations`,
  });
  if (!("fetched" in result)) {
    return result;
  }
  return Array.isArray(result.body)
    ? succeeded("Postiz accepted the key.")
    : failed("unexpected", "Postiz gave an answer that StoryPilot cannot read.");
};

type Tester<Target extends ConnectionTarget> = (
  target: Target,
  tools: ConnectionTools,
) => Promise<ConnectionTestResult>;

const apiTester =
  (
    kind: ApiTarget["kind"],
    run: (target: ApiTarget, tools: ConnectionTools) => Promise<ConnectionTestResult>,
  ): Tester<ConnectionTarget> =>
  (target, tools) =>
    target.kind === kind
      ? run(target, tools)
      : Promise.resolve(failed("config", "This is not that kind of service."));

/**
 * One tester for each connection kind. A new service type does not compile until it is listed here.
 */
const TESTERS = {
  command: (target, tools) =>
    target.kind === "command"
      ? testCommand(target, tools)
      : Promise.resolve(failed("config", "This is not a command.")),
  custom: apiTester("custom", (target) => testCustom(target)),
  flow: (target, tools) =>
    Promise.resolve(
      target.kind === "flow"
        ? chromeMessage("flow", tools.chromeState())
        : failed("config", "This is not Google Flow."),
    ),
  gemini: (target, tools) =>
    Promise.resolve(
      target.kind === "gemini"
        ? chromeMessage("gemini", tools.chromeState())
        : failed("config", "This is not Gemini."),
    ),
  google: apiTester("google", (target) => testGoogle(target)),
  openai: apiTester("openai", (target) => testOpenAi(target)),
  openrouter: apiTester("openrouter", (target) => testOpenRouter(target)),
  plugin: (target, tools) =>
    target.kind === "plugin"
      ? testPlugin(target, tools)
      : Promise.resolve(failed("config", "This is not a plugin.")),
  postiz: (target) =>
    target.kind === "postiz"
      ? testPostiz(target)
      : Promise.resolve(failed("config", "This is not Postiz.")),
  vertex: apiTester("vertex", testVertex),
} as const satisfies Record<ConnectionKind, Tester<ConnectionTarget>>;

const isKnownTarget = (target: TestableConnection): target is ConnectionTarget =>
  KNOWN_KINDS.has(target.kind);

/** Runs the cheap check for one connection. Does not save anything. */
export const testConnection = (
  target: TestableConnection,
  tools: ConnectionTools,
): Promise<ConnectionTestResult> =>
  isKnownTarget(target) ? TESTERS[target.kind](target, tools) : testUnknown(target);
