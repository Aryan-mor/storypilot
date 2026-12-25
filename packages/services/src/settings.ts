import { z } from "zod";
import { apiKeySchema, baseUrlSchema, requiredText, vertexKeySchema } from "./fields";
import type { Program } from "./run-command";
import { MAX_COMMAND_LENGTH, MAX_MODEL_LENGTH, MAX_SERVICE_NAME_LENGTH } from "./service-types";

const common = {
  id: z.uuid(),
  name: requiredText("Enter a name").max(MAX_SERVICE_NAME_LENGTH, "This name is too long"),
};

/** A saved service. `secret` must never reach the UI. */
export const serviceSchema = z.discriminatedUnion("type", [
  z.object({ ...common, secret: apiKeySchema, type: z.enum(["google", "openai"]) }),
  // On its own, so that code can tell it apart by type.
  z.object({ ...common, secret: apiKeySchema, type: z.literal("openrouter") }),
  z.object({ ...common, secret: vertexKeySchema, type: z.literal("vertex") }),
  z.object({
    ...common,
    baseUrl: baseUrlSchema,
    secret: z.string().trim(),
    type: z.literal("custom"),
  }),
  z.object({
    ...common,
    command: requiredText("Enter a command")
      .max(MAX_COMMAND_LENGTH, "This command is too long")
      .refine((command) => !/[\r\n]/.test(command), "Write the command on one line"),
    type: z.literal("command"),
  }),
]);
export type Service = z.infer<typeof serviceSchema>;
/** A service that is reached with requests, not by running a program. */
export type ApiService = Exclude<Service, { type: "command" }>;
/** Who can be asked to do a job: a saved service, or an installed plugin. */
export type Performer = Service | { program: Program; type: "plugin" };

export const choiceSchema = z.object({
  modelId: z.string().trim().max(MAX_MODEL_LENGTH, "This model name is too long"),
  serviceId: z.string().min(1),
  voice: z.string().trim().max(MAX_MODEL_LENGTH, "This voice name is too long").optional(),
});
export type Choice = z.infer<typeof choiceSchema>;

export const serviceStoreSchema = z.object({
  choices: z.object({
    chat: choiceSchema.optional(),
    picture: choiceSchema.optional(),
    voice: choiceSchema.optional(),
  }),
  services: z.array(serviceSchema),
});
export type ServiceStore = z.infer<typeof serviceStoreSchema>;
