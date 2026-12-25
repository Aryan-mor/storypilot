import { z } from "zod";
import type { CharacterId } from "@packages/db/characters/character-id";
import type { PersonContent, ScriptContent } from "@packages/db/scripts/query";
import { findPerson, NARRATOR, type Cast } from "./cast";
import { createLooksSchema, createScriptSchema } from "./script-schema";

const MAX_SHOWN_ISSUES = 3;

const createReader =
  (cast: Cast) =>
  (key: string, context: z.RefinementCtx): CharacterId => {
    const person = findPerson(cast, key.trim());
    if (!person) {
      context.addIssue({ code: "custom", message: `"${key}" is not one of the characters` });
      return z.NEVER;
    }
    return person.id;
  };

const answerSchema = (cast: Cast, newLooks: ScriptContent["looks"]) => {
  const readKey = createReader(cast);
  const readPerson = (text: string, context: z.RefinementCtx): PersonContent => {
    const key = text.trim();
    const known = findPerson(cast, key);
    if (known) {
      return known;
    }
    const [look, second] = newLooks.filter(({ name }) => name === key);
    if (!look || second) {
      const problem = look ? "is the name of two new looks" : "is not one of the characters";
      context.addIssue({ code: "custom", message: `"${key}" ${problem}` });
      return z.NEVER;
    }
    return { id: look.characterId, look: look.name };
  };
  return createScriptSchema({
    character: z.string().transform(readKey),
    person: z.string().transform(readPerson),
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

const parse = <Schema extends z.ZodType>(schema: Schema, value: unknown): z.output<Schema> => {
  const result = schema.safeParse(value);
  if (!result.success) {
    const issues = result.error.issues.slice(0, MAX_SHOWN_ISSUES).map(describeIssue);
    throw new Error(`Gemini's script cannot be used. ${issues.join(". ")}`);
  }
  return result.data;
};

/** Reads the script that Gemini wrote. The error says where it cannot be used. */
export const readScriptAnswer = (answer: string, cast: Cast): ScriptContent => {
  const value = parseJson(answer);
  // The pictures name the new looks, so those are read first.
  const looksSchema = createLooksSchema(z.string().transform(createReader(cast)));
  const { looks } = parse(z.object({ looks: looksSchema }), value);
  return parse(answerSchema(cast, looks), value);
};
