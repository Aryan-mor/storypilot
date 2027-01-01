import { z } from "zod";
import { characterIdSchema } from "@packages/db/characters/character-id";
import type { Database } from "@packages/db/database";
import { episodeIdSchema, type EpisodeId } from "@packages/db/episodes/episode-id";
import { LANGUAGES, languageSchema, type Language } from "@packages/db/episodes/languages";
import { EPISODE_ENDINGS, isQuestionEnding } from "@packages/db/scripts/endings";
import {
  findScript,
  setScriptEnding,
  setScriptTeaser,
  setScriptVote,
} from "@packages/db/scripts/query";
import { shotIdSchema } from "@packages/db/scripts/script-id";
import {
  findScriptVersion,
  saveScriptVersion,
  setVersionTeaser,
} from "@packages/db/scripts/version-query";
import { defineCommand } from "../define-command";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { runImportChecks } from "../helper-skills/import-checks/run-import-checks";
import {
  mustEpisodeLanguage,
  mustOriginalLanguage,
  storyOfEpisode,
} from "../stories/story-languages";
import { readCast } from "./cast";
import { keepScript } from "./keep-script";
import { resolveLooks } from "./known-looks";
import { readKnownPlaces, resolvePlaces } from "./known-places";
import { MAX_IDEA_LENGTH, OPTION_COUNT, TEXT_LENGTHS } from "./script-limits";
import { createScriptSchema } from "./script-schema";
import { convertSequenceScript, sequenceScriptSchema } from "./sequence-import";
import { sourceLanguage } from "./spoken-script";

export const scriptSchema = createScriptSchema({
  character: characterIdSchema.describe("The id of a character of this episode"),
  person: z.object({
    id: characterIdSchema.describe("The id of a character of this episode"),
    look: z
      .string()
      .trim()
      .max(TEXT_LENGTHS.lookName)
      .nullable()
      .default(null)
      .describe("The name of a look of the character, or null for the character's own clothes"),
  }),
  speaker: characterIdSchema
    .nullable()
    .describe("The id of a character of this episode, or null for the narrator"),
});

const readScript = (db: Database, episodeId: EpisodeId) => {
  const { idea, language } = mustFindEpisode(db, episodeId);
  return { idea, language, script: findScript(db, episodeId) ?? null };
};

const versionLineSchema = z.object({
  position: z.number().int().nonnegative(),
  shotId: shotIdSchema,
  style: z.string().trim().min(1).max(TEXT_LENGTHS.style),
  text: z.string().trim().min(1).max(TEXT_LENGTHS.lineText),
});

const mustMatchSource = (
  db: Database,
  episodeId: EpisodeId,
  language: Language,
  lines: readonly z.infer<typeof versionLineSchema>[],
  options: readonly string[],
  question: string,
): void => {
  const script = findScript(db, episodeId);
  if (!script) {
    throw new Error("This episode has no script yet");
  }
  mustEpisodeLanguage(db, episodeId, language);
  if (language === sourceLanguage(db, episodeId)) {
    throw new Error("The source language is the script itself");
  }
  const shots = script.scenes.flatMap(({ shots: ofScene }) => ofScene);
  const expected = shots.flatMap((shot) =>
    shot.lines.map((_line, position) => `${shot.id}:${String(position)}`),
  );
  const given = lines.map(({ position, shotId }) => `${shotId}:${String(position)}`);
  if (expected.join() !== given.join()) {
    throw new Error("The lines must follow the source script, shot by shot");
  }
  if (!isQuestionEnding(script.ending)) {
    return;
  }
  if (question.trim() === "") {
    throw new Error("The vote must have a question");
  }
  if (options.length !== script.options.length) {
    throw new Error("The vote must have the same number of options as the source script");
  }
};

export const SCRIPT_COMMANDS = {
  "scripts.get": defineCommand({
    description:
      "Read the script of an episode: its ending, places, looks, scenes, shots and spoken lines, with the idea and the language. Each line has a style, which is how it is spoken. looks lists the looks that it uses. A place without placeId or a look without lookId is new and enters the library when the user approves the script. A script without approvedAt still waits for the user. ending is question, to_be_continued, or end_of_story. A missing ending is a question. teaser is the closing question of a to_be_continued episode, or empty. Keep the spoken length and the finished video within minSeconds and maxSeconds of the story (stories.get).",
    effect: "read",
    input: z.object({ episodeId: episodeIdSchema }),
    run: ({ db }, { episodeId }) => readScript(db, episodeId),
  }),
  "scripts.save": defineCommand({
    description:
      "Write the script of an episode. It replaces the whole script, gives every part a new id and withdraws the user's approval, so it has to be approved again. Use the places of the episode and the looks of its characters by name, and list only new ones in places and looks. A shot whose picture would be drawn from the same words keeps its picture. script.ending is question, to_be_continued, or end_of_story. Missing ending means question. A question ending needs a question and 2 or 3 options. The other endings need neither. Keep the spoken length at least minSeconds of the story, and the whole finished video, including pauses and the end card, at most maxSeconds (stories.get). A to_be_continued script may include teaser, a short closing question. Other endings ignore it. Before you write one, read help_get with topic script: the director rules and the self-check.",
    // The old version is gone for good.
    effect: "delete",
    input: z.object({
      idea: z.string().trim().min(1).max(MAX_IDEA_LENGTH).describe("What happens in the episode"),
      language: languageSchema
        .optional()
        .describe("The language of the spoken lines. Left out, the original language of the story"),
      script: scriptSchema,
      episodeId: episodeIdSchema,
    }),
    run: ({ db }, { idea, language, script, episodeId }) => {
      const original = mustOriginalLanguage(storyOfEpisode(db, episodeId));
      if (language !== undefined && language !== original) {
        throw new Error("The script is written in the original language of the story");
      }
      const resolved = resolveLooks(
        readCast(db, episodeId),
        resolvePlaces(readKnownPlaces(db, episodeId), script),
      );
      keepScript(db, episodeId, { ending: script.ending, idea, language: original }, resolved);
      return readScript(db, episodeId);
    },
  }),
  "scripts.setEnding": defineCommand({
    description:
      "Change only how the saved script of an episode closes: question, to_be_continued, or end_of_story. The pictures and line ids stay. This withdraws the user's approval of the script and of every extra language. Switching to a question-free ending clears the saved question and options. Switching back to question leaves the script needing a question and 2 or 3 options before it can be approved again.",
    effect: "write",
    input: z.object({
      ending: z.enum(EPISODE_ENDINGS),
      episodeId: episodeIdSchema,
    }),
    run: ({ db }, { ending, episodeId }) => {
      mustFindEpisode(db, episodeId);
      setScriptEnding(db, episodeId, ending);
      return readScript(db, episodeId);
    },
  }),
  "scripts.setVote": defineCommand({
    description:
      "Write the question and 2 or 3 options of a script whose ending is a question. This withdraws the user's approval of the script and of every extra language. Use it after switching a script back to a question ending, or to change the vote without rewriting the whole script.",
    effect: "write",
    input: z.object({
      episodeId: episodeIdSchema,
      options: z
        .array(z.string().trim().min(1).max(TEXT_LENGTHS.option))
        .min(OPTION_COUNT.min)
        .max(OPTION_COUNT.max),
      question: z.string().trim().min(1).max(TEXT_LENGTHS.question),
    }),
    run: ({ db }, { episodeId, options, question }) => {
      mustFindEpisode(db, episodeId);
      setScriptVote(db, episodeId, question, options);
      return readScript(db, episodeId);
    },
  }),
  "scripts.setClosing": defineCommand({
    description:
      "Write only the closing teaser of a to_be_continued script, or of one extra language. Shot ids, line ids and pictures stay. This withdraws the user's approval of that script or language. Leave language out to change the source script. The teaser is a short question about this episode's cliffhanger; do not include the follow invite, which is a story setting.",
    effect: "write",
    input: z.object({
      episodeId: episodeIdSchema,
      language: z.enum(LANGUAGES).optional(),
      teaser: z.string().trim().min(1).max(TEXT_LENGTHS.teaser),
    }),
    run: ({ db }, { episodeId, language, teaser }) => {
      mustFindEpisode(db, episodeId);
      const script = findScript(db, episodeId);
      if (!script) {
        throw new Error("This episode has no script yet");
      }
      if (script.ending !== "to_be_continued") {
        throw new Error("This episode has no closing teaser");
      }
      if (!language || language === sourceLanguage(db, episodeId)) {
        setScriptTeaser(db, episodeId, teaser);
        return readScript(db, episodeId);
      }
      mustEpisodeLanguage(db, episodeId, language);
      setVersionTeaser(db, episodeId, language, teaser);
      return findScriptVersion(db, episodeId, language) ?? null;
    },
  }),
  "scripts.getVersion": defineCommand({
    description:
      "Read the extra-language spoken lines of an episode: ending, hook, vote, teaser, and each line with its shot id and position. null when that language is not written yet. A version without approvedAt still waits for the user. needsReview means the source script changed and the owner must read the lines again. question and options are empty when the source ending is not a question. teaser is empty when the source ending is not to_be_continued.",
    effect: "read",
    input: z.object({ episodeId: episodeIdSchema, language: languageSchema }),
    run: ({ db }, { episodeId, language }) => {
      mustEpisodeLanguage(db, episodeId, language);
      const version = findScriptVersion(db, episodeId, language);
      if (!version) {
        return null;
      }
      const ending = findScript(db, episodeId)?.ending ?? "question";
      return {
        ...version,
        ending,
        teaser: ending === "to_be_continued" ? version.teaser : "",
      };
    },
  }),
  "scripts.saveVersion": defineCommand({
    description:
      "Save the extra-language spoken lines of an episode. The pictures stay those of the source script. The lines must keep the same shots, speakers and order. Keep a similar spoken length, and keep the whole finished video within maxSeconds of the story (stories.get). This withdraws the user's approval of that language, so it has to be approved again. question and options are required only when the source ending is a question. teaser is the translated closing question when the source ending is to_be_continued.",
    effect: "write",
    input: z.object({
      episodeId: episodeIdSchema,
      hook: z.string().trim().min(1).max(TEXT_LENGTHS.hook),
      language: languageSchema,
      lines: z.array(versionLineSchema).min(1),
      options: z
        .array(z.string().trim().min(1).max(TEXT_LENGTHS.option))
        .max(OPTION_COUNT.max)
        .default([]),
      question: z.string().trim().max(TEXT_LENGTHS.question).default(""),
      teaser: z.string().trim().max(TEXT_LENGTHS.teaser).default(""),
    }),
    run: ({ db }, { episodeId, hook, language, lines, options, question, teaser }) => {
      mustFindEpisode(db, episodeId);
      mustMatchSource(db, episodeId, language, lines, options, question);
      const script = findScript(db, episodeId);
      const vote = script !== undefined && isQuestionEnding(script.ending);
      const closing = script?.ending === "to_be_continued";
      saveScriptVersion(db, episodeId, language, {
        hook,
        lines,
        options: vote ? options : [],
        question: vote ? question : "",
        teaser: closing ? teaser : "",
      });
      return findScriptVersion(db, episodeId, language) ?? null;
    },
  }),
  "scripts.importSequences": defineCommand({
    description:
      "Import a sequence-based script JSON into an episode. A sequence is one shot: with the default dialogue coverage (helper skill dialogue-coverage) write one sequence for each speaker turn, framed as a close-up or over the shoulder of the listener, with short reaction sequences and a wide establishing sequence at each new place, and only one continuous sequence for a whole scene when the user asked for it. Sequences longer than the local video limit split automatically into chained clips sharing the same start frame. Validates fixed left/right character positions within each continuous block and rejects talking sequences starting on a kissing or closed-mouth pose. Silent sequences (0 lines) are allowed. Saves the script and returns the saved script with clip split metadata and warnings: hints from the built-in helper skills that are on for the story (a silent stretch over 4 seconds, two characters speaking in one sequence or a new place that does not open on a wide shot, a first line later than 3 seconds or no dialogue in the first 15 seconds, clothes or state that contradict each other in one sequence). A warning never stops the import. Read the skills with helperSkills_list and fix what the warnings name with scripts_importSequences again. It writes no positions, so those that the scenes had are lost: set them afterwards with scripts_setScenePositions.",
    effect: "delete",
    input: z.object({
      episodeId: episodeIdSchema,
      idea: z.string().trim().min(1).max(MAX_IDEA_LENGTH).describe("What happens in the episode"),
      language: languageSchema
        .optional()
        .describe("The language of the spoken lines. Left out, the original language of the story"),
      sequenceScript: sequenceScriptSchema,
    }),
    run: ({ db }, { episodeId, idea, language, sequenceScript }) => {
      const original = mustOriginalLanguage(storyOfEpisode(db, episodeId));
      if (language !== undefined && language !== original) {
        throw new Error("The script is written in the original language of the story");
      }
      const cast = readCast(db, episodeId);
      const warnings = runImportChecks(db, mustFindEpisode(db, episodeId).storyId, sequenceScript);
      const byName = new Map(
        [...cast.values()].map((member) => [member.name.trim().toLowerCase(), member.id]),
      );
      const converted = convertSequenceScript(sequenceScript, (name) => {
        const id = byName.get(name.trim().toLowerCase());
        if (!id) {
          throw new Error(`Character "${name}" is not in this episode`);
        }
        return id;
      });
      const resolved = resolveLooks(
        cast,
        resolvePlaces(readKnownPlaces(db, episodeId), converted.script),
      );
      keepScript(db, episodeId, { ending: resolved.ending, idea, language: original }, resolved);
      const saved = readScript(db, episodeId);
      const savedShots = saved.script?.scenes.flatMap(({ shots }) => shots) ?? [];
      const persianLines = converted.persianLines.flatMap(
        ({ position, shotIndex, style, text }) => {
          const shot = savedShots[shotIndex];
          return shot ? [{ position, shotId: shot.id, style, text }] : [];
        },
      );
      return {
        ...saved,
        clips: converted.clips,
        ctaLine: converted.ctaLine,
        persianLines,
        warnings,
      };
    },
  }),
};
