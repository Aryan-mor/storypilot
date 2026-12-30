import { toProblem } from "@packages/core/problem";
import { failed, type ConnectionTestResult } from "@packages/services/connection-result";
import type { ConnectionTarget } from "@packages/services/connection-test";
import {
  FLOW_SERVICE,
  GEMINI_SERVICE,
  pluginServiceId,
  type PluginInfo,
} from "@packages/services/service-types";
import { serviceSchema, type Service, type ServiceStore } from "@packages/services/settings";
import type { PostizConnection } from "@packages/social/postiz";
import { POSTIZ_CONNECTION_ID } from "../../shared/connection-test";
import type { ServiceInput } from "../../shared/services";
import { keptSecret } from "./service-settings";

const DRAFT_ID = "00000000-0000-4000-8000-000000000001";
const GONE = "This service no longer exists";

export interface Listed {
  id: string;
  kind: ConnectionTarget["kind"];
  name: string;
}

const targetOfService = (service: Service): ConnectionTarget => {
  switch (service.type) {
    case "command": {
      return { command: service.command, kind: "command" };
    }
    case "custom": {
      return { baseUrl: service.baseUrl, kind: "custom", secret: service.secret };
    }
    case "google":
    case "openai":
    case "openrouter":
    case "vertex": {
      return { kind: service.type, secret: service.secret };
    }
  }
};

/** A saved or built-in connection, by the id the list uses. */
export const savedTarget = (
  id: string,
  store: ServiceStore,
  plugins: readonly PluginInfo[],
  postiz: PostizConnection | undefined,
): ConnectionTarget | ConnectionTestResult => {
  if (id === GEMINI_SERVICE || id === FLOW_SERVICE) {
    return { kind: id };
  }
  if (id === POSTIZ_CONNECTION_ID) {
    return postiz
      ? { address: postiz.address, key: postiz.key, kind: "postiz" }
      : failed("config", "Postiz is not connected.");
  }
  const plugin = plugins.find((one) => pluginServiceId(one.id) === id || one.id === id);
  if (plugin) {
    return { kind: "plugin", pluginId: plugin.id };
  }
  const service = store.services.find((one) => one.id === id);
  return service ? targetOfService(service) : failed("config", GONE);
};

/**
 * The values of the form. An empty key keeps the saved one only while the type and address stay
 * the same, so a saved key is never sent to another host.
 */
export const draftTarget = (
  input: ServiceInput,
  store: ServiceStore,
): ConnectionTarget | ConnectionTestResult => {
  const saved = input.id ? store.services.find(({ id }) => id === input.id) : undefined;
  if (input.id && !saved) {
    return failed("config", GONE);
  }
  const parsed = serviceSchema.safeParse({
    ...input,
    id: saved?.id ?? DRAFT_ID,
    secret: input.secret.trim() || keptSecret(input, saved),
  });
  if (!parsed.success) {
    return failed("config", toProblem(parsed.error).problem);
  }
  return targetOfService(parsed.data);
};

export const listConnections = (
  store: ServiceStore,
  plugins: readonly PluginInfo[],
  postizConnected: boolean,
): Listed[] => [
  { id: GEMINI_SERVICE, kind: "gemini", name: "Gemini in Chrome" },
  { id: FLOW_SERVICE, kind: "flow", name: "Google Flow in Chrome" },
  ...store.services.map((service) => ({
    id: service.id,
    kind: service.type,
    name: service.name,
  })),
  ...plugins.map((plugin) => ({
    id: pluginServiceId(plugin.id),
    kind: "plugin" as const,
    name: plugin.name,
  })),
  ...(postizConnected
    ? [{ id: POSTIZ_CONNECTION_ID, kind: "postiz" as const, name: "Postiz" }]
    : []),
];
