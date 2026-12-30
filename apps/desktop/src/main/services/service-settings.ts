import { toProblem, type Problem } from "@packages/core/problem";
import {
  BUILT_IN_SERVICES,
  DEFAULT_CHOICES,
  needsModel,
  pluginServiceId,
  SERVICE_TITLES,
  WORKS,
  WORKS_OF,
  type PluginInfo,
  type Work,
} from "@packages/services/service-types";
import {
  serviceSchema,
  type Choice,
  type Service,
  type ServiceStore,
} from "@packages/services/settings";
import { voiceSettingsSchema, type VoiceSettings } from "@packages/voice/settings";
import type { ServiceInput, ServicesView, ServiceView } from "../../shared/services";

export type Change = Problem | { ok: true; store: ServiceStore };

export const EMPTY_STORE: ServiceStore = { choices: {}, services: [] };

const GONE = "This service no longer exists";

const failed = (problem: string): Problem => ({ ok: false, problem });

const toServiceView = (service: Service): ServiceView => ({
  baseUrl: service.type === "custom" ? service.baseUrl : "",
  command: service.type === "command" ? service.command : "",
  id: service.id,
  name: service.name,
  type: service.type,
});

export const toView = (
  { choices, services }: ServiceStore,
  plugins: readonly PluginInfo[],
): ServicesView => ({
  choices: {
    chat: choices.chat ?? DEFAULT_CHOICES.chat,
    picture: choices.picture ?? DEFAULT_CHOICES.picture,
    voice: choices.voice,
  },
  // Without the path of the script, which the UI has no use for.
  plugins: plugins.map(({ id, makes, name, settings, version }) => ({
    id,
    makes,
    name,
    settings,
    version,
  })),
  services: services.map(toServiceView),
});

/** A saved key goes only to the type and address it was saved for. */
export const keptSecret = (input: ServiceInput, saved: Service | undefined): string => {
  if (!saved || saved.type === "command" || saved.type !== input.type) {
    return "";
  }
  return saved.type !== "custom" || saved.baseUrl === input.baseUrl ? saved.secret : "";
};

/** Drops the choices of a service, except for the works in `kept`. */
const withoutService = (
  choices: ServiceStore["choices"],
  id: string,
  kept: readonly Work[] = [],
): ServiceStore["choices"] => {
  const keep = (work: Work): Choice | undefined => {
    const choice = choices[work];
    return choice?.serviceId === id && !kept.includes(work) ? undefined : choice;
  };
  return { chat: keep("chat"), picture: keep("picture"), voice: keep("voice") };
};

/** For a plugin that is removed, or that now makes less. Returns the same store if none is chosen. */
export const dropPlugin = (
  store: ServiceStore,
  pluginId: string,
  kept: readonly Work[] = [],
): Change => {
  const choices = withoutService(store.choices, pluginServiceId(pluginId), kept);
  const isSame = WORKS.every((work) => choices[work] === store.choices[work]);
  return { ok: true, store: isSame ? store : { ...store, choices } };
};

export const saveService = (store: ServiceStore, input: ServiceInput, newId: string): Change => {
  const saved = store.services.find(({ id }) => id === input.id);
  if (input.id !== undefined && !saved) {
    return failed(GONE);
  }
  const parsed = serviceSchema.safeParse({
    ...input,
    id: saved?.id ?? newId,
    secret: input.secret.trim() || keptSecret(input, saved),
  });
  if (!parsed.success) {
    return toProblem(parsed.error);
  }
  const services = saved
    ? store.services.map((service) => (service.id === saved.id ? parsed.data : service))
    : [...store.services, parsed.data];
  // Another type has other models, and may not be able to do the same work.
  const isRetyped = saved !== undefined && saved.type !== parsed.data.type;
  const choices = isRetyped ? withoutService(store.choices, saved.id) : store.choices;
  return { ok: true, store: { choices, services } };
};

export const removeService = ({ choices, services }: ServiceStore, id: string): Change => ({
  ok: true,
  store: {
    choices: withoutService(choices, id),
    services: services.filter((service) => service.id !== id),
  },
});

/** A choice that needs no model and no voice, because it can do the work or it cannot. */
const simpleChoice = (
  name: string,
  works: readonly Work[],
  work: Work,
  serviceId: string,
): Problem | { choice: Choice; ok: true } =>
  works.includes(work)
    ? { choice: { modelId: "", serviceId }, ok: true }
    : failed(`${name} cannot do this work`);

const checkChoice = (
  { services }: ServiceStore,
  plugins: readonly PluginInfo[],
  work: Work,
  { modelId, serviceId, voice }: Choice,
): Problem | { choice: Choice; ok: true } => {
  const builtIn = BUILT_IN_SERVICES.find(({ id }) => id === serviceId);
  if (builtIn) {
    return simpleChoice(builtIn.name, [builtIn.work], work, serviceId);
  }
  const plugin = plugins.find(({ id }) => pluginServiceId(id) === serviceId);
  if (plugin) {
    return simpleChoice(plugin.name, plugin.makes, work, serviceId);
  }
  const service = services.find(({ id }) => id === serviceId);
  if (!service) {
    return failed(GONE);
  }
  const works: readonly Work[] = WORKS_OF[service.type];
  if (!works.includes(work)) {
    return failed(`${service.name} cannot do this work`);
  }
  if (needsModel(service.type) && !modelId) {
    return failed("Enter a model");
  }
  if (work === "voice" && !voice) {
    return failed("Enter a voice");
  }
  const choice = {
    modelId: needsModel(service.type) ? modelId : "",
    serviceId,
    voice: work === "voice" ? voice : undefined,
  };
  return { choice, ok: true };
};

export const chooseService = (
  store: ServiceStore,
  plugins: readonly PluginInfo[],
  work: Work,
  choice: Choice | undefined,
): Change => {
  const checked = choice && checkChoice(store, plugins, work, choice);
  if (checked && !checked.ok) {
    return checked;
  }
  return {
    ok: true,
    store: { ...store, choices: { ...store.choices, [work]: checked?.choice } },
  };
};

/** The voice that was saved before there were services. */
export const fromVoiceSettings = (voice: VoiceSettings, id: string): ServiceStore => {
  const service = serviceSchema.parse({
    ...voice,
    id,
    name: SERVICE_TITLES[voice.service],
    type: voice.service,
  });
  const choice = { modelId: voice.modelId, serviceId: id, voice: voice.voice };
  return { choices: { voice: choice }, services: [service] };
};

export const chosenVoice = ({
  choices: { voice },
  services,
}: ServiceStore): Problem | { ok: true; settings: VoiceSettings } => {
  const service = services.find(({ id }) => id === voice?.serviceId);
  const parsed = voiceSettingsSchema.safeParse({ ...service, ...voice, service: service?.type });
  return parsed.success
    ? { ok: true, settings: parsed.data }
    : failed("Choose who speaks under Connections.");
};
