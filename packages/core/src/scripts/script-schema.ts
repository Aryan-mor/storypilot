import { z } from "zod";
import type { CharacterId } from "@packages/db/characters/character-id";
import { MOTIONS } from "@packages/db/scripts/motions";
import {
  MAX_LINES,
  MAX_PEOPLE,
  MAX_PLACES,
  MAX_SHOTS,
  OPTION_COUNT,
  TEXT_LENGTHS,
} from "./script-limits";

const textSchema = (length: number, description: string) =>
  z.string().trim().min(1).max(length).describe(description);

interface PeopleSchemas<
  Character extends z.core.$ZodType<CharacterId>,
  Speaker extends z.core.$ZodType<CharacterId | null>,
> {
  /** Reads one character of the story. */
  character: Character;
  /** Reads a character or the narrator, who is empty in the result. */
  speaker: Speaker;
}

/** A script from Gemini or from an agent. They differ only in how they name the characters. */
export const createScriptSchema = <
  Character extends z.core.$ZodType<CharacterId>,
  Speaker extends z.core.$ZodType<CharacterId | null>,
>({
  character,
  speaker,
}: PeopleSchemas<Character, Speaker>) => {
  const lineSchema = z.object({
    speaker,
    style: textSchema(
      TEXT_LENGTHS.style,
      "How to say it, in English, such as: calm, a bit worried",
    ),
    text: textSchema(TEXT_LENGTHS.lineText, "The spoken words, in the language of the story"),
  });

  const shotSchema = z.object({
    characters: z
      .array(character)
      .max(MAX_PEOPLE)
      .refine((ids) => new Set(ids).size === ids.length, "The same character is listed twice")
      .describe("Who is in the picture"),
    lines: z
      .array(lineSchema)
      .min(1)
      .max(MAX_LINES)
      .describe("What is heard while the picture is shown"),
    motion: z.enum(MOTIONS).describe("How the video moves over the picture"),
    picture: textSchema(TEXT_LENGTHS.picture, "What the camera sees, in English"),
  });

  const sceneSchema = z.object({
    place: textSchema(TEXT_LENGTHS.placeName, "The name of one of the places"),
    shots: z.array(shotSchema).min(1),
    time: textSchema(TEXT_LENGTHS.time, "Time of day, light and weather, in English"),
  });

  const placeSchema = z.object({
    changedFrom: z
      .string()
      .trim()
      .max(TEXT_LENGTHS.placeName)
      .nullish()
      .describe(
        "Only for a place that something changed for good: the name of the earlier place it shows afterwards",
      ),
    description: textSchema(
      TEXT_LENGTHS.placeDescription,
      "The place without people: its fixed landmarks and what stands there, in English",
    ),
    name: textSchema(TEXT_LENGTHS.placeName, "A short name, used by the scenes"),
  });

  return z
    .object({
      hook: textSchema(TEXT_LENGTHS.hook, "A few words shown over the first picture"),
      options: z
        .array(textSchema(TEXT_LENGTHS.option, "One way the story can go on"))
        .min(OPTION_COUNT.min)
        .max(OPTION_COUNT.max),
      places: z.array(placeSchema).min(1).max(MAX_PLACES),
      question: textSchema(TEXT_LENGTHS.question, "What the viewers vote on at the end"),
      scenes: z.array(sceneSchema).min(1),
    })
    .superRefine(({ places, scenes }, context) => {
      const names = new Set(places.map(({ name }) => name));
      if (names.size !== places.length) {
        context.addIssue({
          code: "custom",
          message: "Two places have the same name",
          path: ["places"],
        });
      }
      const earlier = new Set<string>();
      for (const [index, { changedFrom, name }] of places.entries()) {
        if (changedFrom && !earlier.has(changedFrom)) {
          context.addIssue({
            code: "custom",
            message: `"${changedFrom}" is not an earlier place`,
            path: ["places", index, "changedFrom"],
          });
        }
        earlier.add(name);
      }
      for (const [index, { place }] of scenes.entries()) {
        if (!names.has(place)) {
          context.addIssue({
            code: "custom",
            message: `"${place}" is not one of the places`,
            path: ["scenes", index, "place"],
          });
        }
      }
      if (scenes.reduce((sum, { shots }) => sum + shots.length, 0) > MAX_SHOTS) {
        context.addIssue({
          code: "custom",
          message: `A script has at most ${MAX_SHOTS} shots`,
          path: ["scenes"],
        });
      }
    });
};
