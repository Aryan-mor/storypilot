import { z } from "zod";
import type { CharacterId } from "@packages/db/characters/character-id";
import type { ScriptContent } from "@packages/db/scripts/query";
import { NARRATOR, type Cast } from "./cast";
import { createScriptSchema } from "./script-schema";

const MAX_SHOWN_ISSUES = 3;

const answerSchema = (cast: Cast) => {
  const readKey = (key: string, context: z.RefinementCtx): CharacterId => {
    const character = cast.get(key.trim());
    if (!character) {
      context.addIssue({ code: "custom", message: `"${key}" is not one of the characters` });
      return z.NEVER;
    }
    return character.id;
  };
  return createScriptSchema({
    character: z.string().transform(readKey),
    speaker: z
      .string()
      .transform((key, context) => (key.trim() === NARRATOR ? null : readKey(key, context))),
  });
};

const parseJson = (answer: string): unknown => {
  try {
    return JSON.parse(answer);
  } catch {
    throw new Error("Gemini's answer is cut off or not valid JSON. Ask again.");
  }
};

const describeIssue = ({ message, path }: z.core.$ZodIssue): string =>
  path.length === 0 ? message : `${path.map(String).join(".")}: ${message}`;

/** Reads the script that Gemini wrote. The error says where it cannot be used. */
export const readScriptAnswer = (answer: string, cast: Cast): ScriptContent => {
  const script = answerSchema(cast).safeParse(parseJson(answer));
  if (!script.success) {
    const issues = script.error.issues.slice(0, MAX_SHOWN_ISSUES).map(describeIssue);
    throw new Error(`Gemini's script cannot be used. ${issues.join(". ")}`);
  }
  return script.data;
};
