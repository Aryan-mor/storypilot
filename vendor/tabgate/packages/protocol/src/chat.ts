import { z } from "zod";
import { accountsSchema } from "./accounts";
import { CHAT_STEPS } from "./chat-steps";
import { ANSWER_PART_LENGTH, MAX_CHAT_PROMPT_LENGTH, MAX_PROBLEM_LENGTH } from "./limits";

/** The address of a chat inside Gemini, without the host. */
export const geminiChatPathSchema = z
  .string()
  .regex(/^\/app\/[\w-]+$/)
  .brand<"GeminiChatPath">();
export type GeminiChatPath = z.infer<typeof geminiChatPathSchema>;

const id = z.uuid();

/** What the app asks the extension to do in Gemini. */
export const chatOrderSchema = z.discriminatedUnion("type", [
  z.object({
    accounts: accountsSchema.optional(),
    /** Without it, or when it is gone, the message starts a new chat. So it must explain itself. */
    chat: geminiChatPathSchema.optional(),
    id,
    prompt: z.string().trim().min(1).max(MAX_CHAT_PROMPT_LENGTH),
    type: z.literal("chatStart"),
  }),
  z.object({ id, type: z.literal("chatStop") }),
]);
export type ChatOrder = z.infer<typeof chatOrderSchema>;

/** What the extension reports about the message. */
export const chatReportSchema = z.discriminatedUnion("type", [
  z.object({ id, step: z.enum(CHAT_STEPS), type: z.literal("chatStep") }),
  z.object({ id, path: geminiChatPathSchema, type: z.literal("chatOpened") }),
  z.object({
    id,
    isLast: z.boolean(),
    text: z.string().max(ANSWER_PART_LENGTH),
    type: z.literal("chatAnswerPart"),
  }),
  z.object({
    id,
    /** Gemini itself warned about limits or activity, so nothing may start until the user looked. */
    isWarning: z.boolean(),
    problem: z.string().min(1).max(MAX_PROBLEM_LENGTH),
    type: z.literal("chatFailed"),
  }),
]);
export type ChatReport = z.infer<typeof chatReportSchema>;

type AnswerPart = Pick<Extract<ChatReport, { type: "chatAnswerPart" }>, "isLast" | "text">;

/** The answer in parts that each fit in one message. */
export const splitAnswer = (answer: string): AnswerPart[] => {
  const count = Math.max(1, Math.ceil(answer.length / ANSWER_PART_LENGTH));
  return Array.from({ length: count }, (_value, index) => ({
    isLast: index === count - 1,
    text: answer.slice(index * ANSWER_PART_LENGTH, (index + 1) * ANSWER_PART_LENGTH),
  }));
};
