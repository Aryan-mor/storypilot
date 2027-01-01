import { z } from "zod";

export const TABGATE_SITES = ["flow", "gemini"] as const;
export type TabgateSite = (typeof TABGATE_SITES)[number];

export const CHROME_STATES = ["unpaired", "offline", "connected", "unavailable"] as const;

export const CHAT_STEPS = ["opening", "preparing", "answering"] as const;
export type TabgateChatStep = (typeof CHAT_STEPS)[number];

/** The schemas read what `fromWire` made of a reply. */
export const helloSchema = z.object({
  apiVersion: z.number().int(),
  capabilities: z.array(z.string()),
  chrome: z.enum(CHROME_STATES),
  name: z.string(),
  object: z.literal("tabgate.hello"),
  version: z.string(),
});
export type TabgateHello = z.infer<typeof helloSchema>;

export const statusSchema = z.object({
  accounts: z.array(z.string()),
  app: z.object({ id: z.string(), name: z.string(), permissions: z.array(z.string()) }),
  chrome: z.enum(CHROME_STATES),
  limits: z.object({
    chatPrompt: z.number(),
    fileBytes: z.number(),
    prompt: z.number(),
    references: z.number(),
  }),
  line: z.object({ running: z.number(), waiting: z.number() }),
  models: z.object({ chat: z.string(), picture: z.string() }),
  object: z.literal("tabgate.status"),
  warnings: z.array(z.object({ id: z.string(), message: z.string(), site: z.enum(TABGATE_SITES) })),
});
export type TabgateStatus = z.infer<typeof statusSchema>;

export const proofSchema = z.object({ proof: z.string().regex(/^[0-9a-f]{64}$/) });

export const connectSchema = z.object({
  code: z.string(),
  expiresAt: z.number(),
  id: z.string(),
});

export const redeemSchema = z.union([
  z.object({ appId: z.string(), key: z.string().min(1), permissions: z.array(z.string()) }),
  z.object({ status: z.literal("waiting") }),
]);

export const disconnectSchema = z.object({ deleted: z.literal(true) });

export const projectSchema = z.object({
  flowProject: z.string().nullable(),
  name: z.string(),
  object: z.literal("tabgate.project"),
});

export const errorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});

export const requestViewSchema = z.object({
  error: errorSchema.shape.error.nullable(),
  flowProject: z.string().nullable(),
  geminiChat: z.string().nullable(),
  id: z.string(),
  object: z.literal("tabgate.request"),
  revision: z.number().int(),
  sent: z.boolean(),
  status: z.enum(["waiting", "working", "done", "failed", "cancelled"]),
  /** A newer tabgate can know more steps, which are then not shown. */
  step: z.string(),
});
export type RequestView = z.infer<typeof requestViewSchema>;

export const pictureResultSchema = z.object({
  data: z.tuple([z.object({ b64Json: z.base64() })]),
});

export const videoResultSchema = z.object({
  data: z.tuple([z.object({ mediaType: z.literal("video/mp4"), path: z.string().min(1) })]),
});

/** What tabgate kept of a video, also after a restart. */
export const keptVideoSchema = z.object({
  error: errorSchema.shape.error.nullable(),
  id: z.string(),
  object: z.literal("tabgate.video"),
  path: z.string().nullable(),
  /** "sent" means that the order left, and tabgate does not know what came of it. */
  status: z.enum(["done", "failed", "sent"]),
});

export const answerResultSchema = z.object({
  choices: z.tuple([z.object({ message: z.object({ content: z.string() }) })]),
});
