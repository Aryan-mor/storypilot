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

/** Gemini in Chrome and Google Flow in Chrome need no saving. */
export const GEMINI_SERVICE = "gemini";
export const FLOW_SERVICE = "flow";

export const BUILT_IN_SERVICES = [
  { id: GEMINI_SERVICE, name: "Gemini in Chrome", work: "chat" },
  { id: FLOW_SERVICE, name: "Google Flow in Chrome", work: "picture" },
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

/** An installed plugin, as its manifest says. */
export interface PluginInfo {
  id: string;
  makes: readonly PluginWork[];
  name: string;
  version: string;
}

/** The id of a plugin among the choices. A saved service has a UUID, so they never meet. */
export const pluginServiceId = (pluginId: string): string => `plugin:${pluginId}`;

/** A command knows its own model. */
export const needsModel = (type: ServiceType): boolean => type !== "command";
