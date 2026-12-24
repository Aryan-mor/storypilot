import { z } from "zod";

/** The address of a project inside Flow, without the host. */
export const flowProjectPathSchema = z
  .string()
  .regex(/^\/project\/[\w-]+$/)
  .brand<"FlowProjectPath">();
export type FlowProjectPath = z.infer<typeof flowProjectPathSchema>;

/** Asks for a project of its own, for a story that has none yet. */
export const NEW_FLOW_PROJECT = "new";

export const flowProjectChoiceSchema = z.union([
  z.literal(NEW_FLOW_PROJECT),
  flowProjectPathSchema,
]);
export type FlowProjectChoice = z.infer<typeof flowProjectChoiceSchema>;
