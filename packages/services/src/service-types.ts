export const WORKS = ["chat", "picture", "voice"] as const;
export type Work = (typeof WORKS)[number];

/** `custom` is any other service with OpenAI-style addresses, local ones included. */
export const SERVICE_TYPES = [
  "google",
  "vertex",
  "openai",
  "openrouter",
  "custom",
  "command",
] as const;
export type ServiceType = (typeof SERVICE_TYPES)[number];

/** Gemini and Google Flow through tabgate need no saving. */
export const GEMINI_SERVICE = "gemini";
export const FLOW_SERVICE = "flow";

export const BUILT_IN_SERVICES = [
  { id: GEMINI_SERVICE, name: "Gemini through tabgate", work: "chat" },
  { id: FLOW_SERVICE, name: "Google Flow through tabgate", work: "picture" },
] as const;

/** Who does the work for a user who chose nothing. Voice has no such choice. */
export const DEFAULT_CHOICES = {
  chat: { modelId: "", serviceId: GEMINI_SERVICE },
  picture: { modelId: "", serviceId: FLOW_SERVICE },
} as const;

export const WORKS_OF = {
  command: ["chat", "picture"],
  custom: WORKS,
  google: WORKS,
  openai: WORKS,
  openrouter: WORKS,
  vertex: WORKS,
} as const satisfies Record<ServiceType, readonly Work[]>;

export const SERVICE_TITLES = {
  command: "Command line",
  custom: "Other service",
  google: "Google AI Studio",
  openai: "OpenAI",
  openrouter: "OpenRouter",
  vertex: "Google Vertex AI",
} as const satisfies Record<ServiceType, string>;

export const MAX_SERVICE_NAME_LENGTH = 60;
export const MAX_COMMAND_LENGTH = 2000;
export const MAX_MODEL_LENGTH = 200;

/** What an installed plugin can do. Voice is not offered to plugins yet. */
export const PLUGIN_WORKS = ["chat", "picture"] as const;
export type PluginWork = (typeof PLUGIN_WORKS)[number];

export const PLUGIN_FIELD_TYPES = ["text", "secret", "choice"] as const;
export type PluginFieldType = (typeof PLUGIN_FIELD_TYPES)[number];

interface FieldText {
  hint?: string | undefined;
  /** The name under which the script gets the value. */
  key: string;
  label: string;
}

/** A value that a plugin asks the user for. */
export type PluginField =
  | (FieldText & { type: "secret" | "text" })
  | (FieldText & { options: readonly string[]; type: "choice" });

export const MAX_PLUGIN_FIELDS = 10;
/** With the number of fields, this keeps the settings within what an environment variable holds. */
export const MAX_SETTING_LENGTH = 1000;

/** An installed plugin, as its manifest says. */
export interface PluginInfo {
  id: string;
  makes: readonly PluginWork[];
  name: string;
  /** A plugin with settings has its own page in the menu. */
  settings: readonly PluginField[];
  version: string;
}

/** The id of a plugin among the choices. A saved service has a UUID, so they never meet. */
export const pluginServiceId = (pluginId: string): string => `plugin:${pluginId}`;

/** A command knows its own model. */
export const needsModel = (type: ServiceType): boolean => type !== "command";
