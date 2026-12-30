import { z } from "zod";

/** The address of a project inside Flow, without the host. */
export const flowProjectPathSchema = z
  .string()
  .regex(/^\/project\/[\w-]+$/)
  .brand<"FlowProjectPath">();
export type FlowProjectPath = z.infer<typeof flowProjectPathSchema>;

/** The address of a chat inside Gemini, without the host. */
export const geminiChatPathSchema = z
  .string()
  .regex(/^\/app\/[\w-]+$/)
  .brand<"GeminiChatPath">();
export type GeminiChatPath = z.infer<typeof geminiChatPathSchema>;
