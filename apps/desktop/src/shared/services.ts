import { z } from "zod";
import type { Problem } from "@packages/core/problem";
import {
  SERVICE_TYPES,
  type PluginInfo,
  type ServiceType,
  type Work,
} from "@packages/services/service-types";
import type { Choice } from "@packages/services/settings";

export type { Choice } from "@packages/services/settings";

/** What the form sends. Without an id it adds one. An empty `secret` keeps the saved key. */
export const serviceInputSchema = z.object({
  baseUrl: z.string(),
  command: z.string(),
  id: z.string().optional(),
  name: z.string(),
  secret: z.string(),
  type: z.enum(SERVICE_TYPES),
});
export type ServiceInput = z.infer<typeof serviceInputSchema>;

/** A saved service as the UI may see it: without the key. */
export interface ServiceView {
  baseUrl: string;
  command: string;
  id: string;
  name: string;
  type: ServiceType;
}

export interface ServicesView {
  choices: { chat: Choice; picture: Choice; voice?: Choice | undefined };
  plugins: PluginInfo[];
  services: ServiceView[];
}

export type ServicesResult = (ServicesView & { ok: true }) | Problem;

/** Not commands, because a command line and a plugin run programs, and a service costs money. */
export interface ServicesApi {
  /** Without a choice, nobody does the work. Only voice can be left like that. */
  choose: (work: Work, choice?: Choice) => Promise<ServicesResult>;
  /** The main process asks for the folder and whether to install it. */
  installPlugin: () => Promise<ServicesResult>;
  read: () => Promise<ServicesView>;
  remove: (id: string) => Promise<ServicesResult>;
  removePlugin: (id: string) => Promise<ServicesResult>;
  save: (input: ServiceInput) => Promise<ServicesResult>;
}
