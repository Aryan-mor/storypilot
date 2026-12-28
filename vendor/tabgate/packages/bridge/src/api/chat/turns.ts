import { createHash } from "node:crypto";
import { z } from "zod";
import { ApiError } from "../api-error";

const TEXT_PARTS = new Set(["input_text", "output_text", "text"]);
const LABELS = { assistant: "Assistant", system: "System", user: "User" } as const;

export type Role = keyof typeof LABELS;

/** One message of a conversation. */
export interface Turn {
  role: Role;
  text: string;
}

const partSchema = z.object({ text: z.string().optional(), type: z.string() });

const textOfParts = (parts: readonly z.output<typeof partSchema>[]): string =>
  parts
    .map(({ text, type }) => {
      if (!TEXT_PARTS.has(type)) {
        throw new ApiError(
          "unsupported_parameter",
          "Only text can be sent to Gemini. Pictures and files in a message are not supported.",
        );
      }
      return text ?? "";
    })
    .join("");

export const contentSchema = z
  .union([z.string(), z.array(partSchema).transform(textOfParts)])
  .nullish()
  .transform((content) => content ?? "");

export const roleSchema = z
  .enum(["assistant", "developer", "system", "user"])
  .transform((role): Role => (role === "developer" ? "system" : role));

/** The text for Gemini. One message of the user goes as it is, more get their roles named. */
export const composePrompt = (turns: readonly Turn[]): string => {
  const [first] = turns;
  if (turns.length === 1 && first?.role === "user") {
    return first.text;
  }
  const isSystem = ({ role }: Turn): boolean => role === "system";
  return [...turns.filter(isSystem), ...turns.filter((turn) => !isSystem(turn))]
    .map(({ role, text }) => `${LABELS[role]}: ${text}`)
    .join("\n\n");
};

/**
 * Stands for every message so far without keeping their text. `before` is the key of the messages
 * that came first, or empty.
 */
export const historyKey = (before: string, turns: readonly Turn[]): string =>
  turns.reduce(
    (key, { role, text }) =>
      createHash("sha256")
        .update(JSON.stringify([key, role, text.trim()]))
        .digest("hex"),
    before,
  );
