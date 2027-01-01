import { z } from "zod";
import type { CharacterId } from "@packages/db/characters/character-id";
import { EPISODE_ENDINGS } from "@packages/db/scripts/endings";
import { MOTIONS } from "@packages/db/scripts/motions";
import type { PersonContent } from "@packages/db/scripts/query";
import { FRAMINGS, SFX_KINDS, SIDES } from "@packages/db/scripts/style-enums";
import {
  MAX_LINES,
  MAX_LOOKS,
  MAX_PEOPLE,
  MAX_PLACES,
  MAX_SHOTS,
  OPTION_COUNT,
  TEXT_LENGTHS,
} from "./script-limits";

const textSchema = (length: number, description: string) =>
  z.string().trim().min(1).max(length).describe(description);

/** The looks that a script adds. `character` reads whose look it is. */
export const createLooksSchema = <Character extends z.core.$ZodType<CharacterId>>(
  character: Character,
) =>
  z
    .array(
      z.object({
        characterId: character,
        name: textSchema(
          TEXT_LENGTHS.lookName,
          "A short name that no other look of the character has",
        ),
        // A look of the library already has one.
        outfit: z
          .string()
          .trim()
          .max(TEXT_LENGTHS.outfit)
          .default("")
          .describe(
            "Everything the character wears from head to toe and their condition, in English",
          ),
      }),
    )
    .max(MAX_LOOKS)
    .default([])
    .describe(
      "Only the new looks: other clothes or another condition of a character. Face, hair and body stay the same.",
    );

const isListedOnce = (positions: readonly object[]): boolean =>
  new Set(positions.map((position) => "characterId" in position && position.characterId)).size ===
  positions.length;

/** Who is where in a scene. `character` reads who it is. */
export const createPositionsSchema = <Character extends z.core.$ZodType<CharacterId>>(
  character: Character,
) =>
  z
    .array(
      z.object({
        characterId: character,
        side: z.enum(SIDES).describe("The part of the frame, as the viewer sees it"),
        spot: textSchema(
          TEXT_LENGTHS.spot,
          "Seated or standing, on what, where and facing which way, in English",
        ),
      }),
    )
    .max(MAX_PEOPLE)
    .refine(isListedOnce, "The same character is listed twice")
    .describe("Who is where in the scene, listed from the viewer's left to right");

interface PeopleSchemas<
  Character extends z.core.$ZodType<CharacterId>,
  Person extends z.core.$ZodType<PersonContent>,
  Speaker extends z.core.$ZodType<CharacterId | null>,
> {
  /** Reads one character of the story. */
  character: Character;
  /** Reads one character in a look. */
  person: Person;
  /** Reads a character or the narrator, who is empty in the result. */
  speaker: Speaker;
}

/** A script from Gemini or from an agent. They differ only in how they name the characters. */
export const createScriptSchema = <
  Character extends z.core.$ZodType<CharacterId>,
  Person extends z.core.$ZodType<PersonContent>,
  Speaker extends z.core.$ZodType<CharacterId | null>,
>({
  character,
  person,
  speaker,
}: PeopleSchemas<Character, Person, Speaker>) => {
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
      .array(person)
      .max(MAX_PEOPLE)
      .refine(
        (people) => new Set(people.map(({ id }) => id)).size === people.length,
        "The same character is listed twice",
      )
      .describe("Who is in the picture"),
    lines: z
      .array(lineSchema)
      .max(MAX_LINES)
      .describe(
        "What is heard while the picture is shown. Empty only for a silent shot of a video episode, such as a reaction or an establishing shot",
      ),
    cropX: z
      .number()
      .min(0)
      .max(1)
      .nullish()
      .describe("Optional horizontal crop focus in [0, 1] when framing crops the picture"),
    cropY: z
      .number()
      .min(0)
      .max(1)
      .nullish()
      .describe("Optional vertical crop focus in [0, 1] when framing crops the picture"),
    cropZoom: z
      .number()
      .min(1)
      .max(3)
      .nullish()
      .describe("Optional zoom factor in [1, 3] when framing crops the picture"),
    flashbackCaption: z
      .string()
      .trim()
      .max(TEXT_LENGTHS.flashbackCaption)
      .optional()
      .describe("Short time label shown at top during a flashback shot, in the story language"),
    framing: z
      .enum(FRAMINGS)
      .optional()
      .describe("Render-time framing: wide, medium, closeup, or insert"),
    isFlashback: z
      .boolean()
      .optional()
      .describe("True when this shot is a flashback cut-in with warm desaturated memory grading"),
    motion: z.enum(MOTIONS).describe("How the video moves over the picture"),
    picture: textSchema(TEXT_LENGTHS.picture, "What the camera sees, in English"),
    reusePictureOf: z
      .number()
      .int()
      .min(0)
      .nullish()
      .describe("Zero-based index of an earlier shot whose picture this shot reuses with a crop"),
    sfx: z
      .enum(SFX_KINDS)
      .optional()
      .describe("Optional sound effect on the shot beat: none, whoosh, footsteps, door, shock"),
  });

  const sceneSchema = z.object({
    flashbackCaption: z
      .string()
      .trim()
      .max(TEXT_LENGTHS.flashbackCaption)
      .optional()
      .describe("Short time label shown at top during a flashback scene, in the story language"),
    isFlashback: z
      .boolean()
      .optional()
      .describe("True when this scene is a flashback with warm desaturated memory grading"),
    place: textSchema(TEXT_LENGTHS.placeName, "The name of a place of the episode or of a new one"),
    positions: createPositionsSchema(character).optional(),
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
        "Only for a place that something changed for good: the name of the place of the episode, or of the earlier new one, that it shows afterwards",
      ),
    // A place of the library already has one.
    description: z
      .string()
      .trim()
      .max(TEXT_LENGTHS.placeDescription)
      .default("")
      .describe("The place without people: its fixed landmarks and what stands there, in English"),
    name: textSchema(TEXT_LENGTHS.placeName, "A short name, used by the scenes"),
  });

  return z
    .object({
      ending: z
        .enum(EPISODE_ENDINGS)
        .default("question")
        .describe("question, to_be_continued, or end_of_story. Missing means question."),
      hook: textSchema(TEXT_LENGTHS.hook, "A few words shown over the first picture"),
      looks: createLooksSchema(character),
      options: z
        .array(textSchema(TEXT_LENGTHS.option, "One way the story can go on"))
        .max(OPTION_COUNT.max)
        .default([])
        .describe("2 or 3 ways the story can go on. Empty when the ending is not a question."),
      places: z
        .array(placeSchema)
        .max(MAX_PLACES)
        .describe("Only the new places. Scenes use the places of the episode by name."),
      question: z
        .string()
        .trim()
        .max(TEXT_LENGTHS.question)
        .default("")
        .describe("What the viewers vote on at the end. Empty when the ending is not a question."),
      scenes: z.array(sceneSchema).min(1),
      teaser: z
        .string()
        .trim()
        .max(TEXT_LENGTHS.teaser)
        .default("")
        .describe(
          "A short closing question about this episode's cliffhanger and main character. Empty when the ending is not to_be_continued, and on older scripts.",
        ),
    })
    .superRefine(({ ending, options, question, scenes }, context) => {
      if (scenes.reduce((sum, { shots }) => sum + shots.length, 0) > MAX_SHOTS) {
        context.addIssue({
          code: "custom",
          message: `A script has at most ${MAX_SHOTS} shots`,
          path: ["scenes"],
        });
      }
      if (ending !== "question") {
        return;
      }
      if (question.length < 1) {
        context.addIssue({
          code: "custom",
          message: "A question ending needs a question",
          path: ["question"],
        });
      }
      if (options.length < OPTION_COUNT.min || options.length > OPTION_COUNT.max) {
        context.addIssue({
          code: "custom",
          message: `A question ending needs ${OPTION_COUNT.min} or ${OPTION_COUNT.max} options`,
          path: ["options"],
        });
      }
    })
    .transform((script) => {
      if (script.ending === "question") {
        return { ...script, teaser: "" };
      }
      if (script.ending === "to_be_continued") {
        return { ...script, options: [], question: "" };
      }
      return { ...script, options: [], question: "", teaser: "" };
    });
};
