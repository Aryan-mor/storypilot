import { z } from "zod";
import { characterIdSchema } from "@packages/db/characters/character-id";
import { listCast } from "@packages/db/characters/query";
import type { Database } from "@packages/db/database";
import { episodeIdSchema, type EpisodeId } from "@packages/db/episodes/episode-id";
import { MOTIONS } from "@packages/db/scripts/motions";
import { findEpisodeOfScene, setScenePositions } from "@packages/db/scripts/position-query";
import {
  findScript,
  setSceneFlashback,
  setShotFlashback,
  setShotFraming,
  setShotSfx,
  setShotVideo,
  type SavedShot,
  type Script,
  type ScriptContent,
} from "@packages/db/scripts/query";
import { sceneIdSchema, shotIdSchema, type ShotId } from "@packages/db/scripts/script-id";
import { FRAMINGS, SFX_KINDS } from "@packages/db/scripts/style-enums";
import { defineCommand } from "../define-command";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { SHOT_GONE } from "../problem";
import { readCast } from "./cast";
import { reviewCoverage } from "./coverage-review";
import { keepScript } from "./keep-script";
import { resolveLooks } from "./known-looks";
import { scriptSchema } from "./script-commands";
import { MAX_LINES, TEXT_LENGTHS } from "./script-limits";
import { createPositionsSchema } from "./script-schema";
import { splitShotByTurns } from "./split-shot";

const shotFields = scriptSchema.in.shape.scenes.element.shape.shots.element.shape;

const changeSchema = z.object(shotFields).partial();

const SCENE_GONE = "The script has no scene with this id. Read it again with scripts_get";

/** The scenes of a script with the given fields of one shot replaced. */
const withShot = (script: Script, shotId: ShotId, change: z.output<typeof changeSchema>) => {
  // The movement was written for the picture as it was.
  const newPicture = change.picture === undefined ? {} : { movement: "" };
  const changed = ({ id, ...shot }: SavedShot) =>
    id === shotId ? { ...shot, ...newPicture, ...change } : { ...shot };
  if (!script.scenes.some(({ shots }) => shots.some(({ id }) => id === shotId))) {
    throw new Error(SHOT_GONE);
  }
  return script.scenes.map(({ flashbackCaption, isFlashback, place, positions, shots, time }) => ({
    flashbackCaption,
    isFlashback,
    place,
    positions,
    shots: shots.map(changed),
    time,
  }));
};

/** Saves the script again with other scenes. Like every change of a script, it needs approval again. */
const rewriteScenes = <Edit extends { scenes: ScriptContent["scenes"] }>(
  db: Database,
  episodeId: EpisodeId,
  edit: (script: Script) => Edit,
) => {
  const { idea, language } = mustFindEpisode(db, episodeId);
  const script = findScript(db, episodeId);
  if (!script || idea === null || language === null) {
    throw new Error("This episode has no script yet");
  }
  const { ending, hook, looks, options, places, question, teaser } = script;
  const next = { ending, hook, looks, options, places, question, teaser };
  const edited = edit(script);
  const resolved = resolveLooks(readCast(db, episodeId), { ...next, scenes: edited.scenes });
  keepScript(db, episodeId, { ending, idea, language }, resolved);
  return { edited, saved: { idea, language, script: findScript(db, episodeId) ?? null } };
};

export const SHOT_COMMANDS = {
  "scripts.saveShot": defineCommand({
    description:
      "Change one shot of the saved script of an episode without sending the whole script: its picture, motion, characters, lines, framing, crop, flashback or sfx. Give only what changes, and a list replaces the old list. Like scripts_save it withdraws the user's approval of the script, and every part gets a new id, so read the ids again. A shot whose picture would be drawn from the same words keeps its picture. Characters and speakers are ids of the episode, and a look is named as in scripts_get. Before you change a shot, read help_get with topic script: the director rules and the self-check.",
    // The old version is gone for good.
    effect: "delete",
    input: z.object({ ...changeSchema.shape, episodeId: episodeIdSchema, shotId: shotIdSchema }),
    run: ({ db }, { episodeId, shotId, ...change }) => {
      if (Object.keys(change).length === 0) {
        throw new Error("Give what changes in the shot: picture, motion, characters or lines");
      }
      const { saved } = rewriteScenes(db, episodeId, (script) => ({
        scenes: withShot(script, shotId, change),
      }));
      return saved;
    },
  }),
  "scripts.splitShotBySpeaker": defineCommand({
    description:
      'Cut one shot of the saved script into a shot for each speaker turn (dialogue coverage): consecutive lines of the same speaker stay together, and every change of speaker, the narrator included, starts a new shot. Without pictures, each turn becomes a close-up crop of its speaker from the picture of the shot, which stays as it is, and the crop sits where the picture says "Name (left)" or by the order of the characters (set the crop of a turn with scripts_setShotFraming when it is off). With pictures, one new picture text for each turn in order (a close-up of the speaker, or over the shoulder of the listener, who is seen from behind), the turns are drawn again and need their approval. Like scripts_saveShot it withdraws the user\'s approval of the script and every part gets a new id, so read the ids again from newShotIds. The choice of who is seen speaking is cleared, so each turn follows its own lines. Use it for a shot that takes_status or scripts_reviewCoverage says has two speakers.',
    // The old version is gone for good.
    effect: "delete",
    input: z.object({
      episodeId: episodeIdSchema,
      pictures: z
        .array(z.string().trim().min(1).max(TEXT_LENGTHS.picture))
        .min(2)
        .max(MAX_LINES)
        .optional()
        .describe(
          "A new picture text for each speaker turn, in order. Left out, the turns crop the old picture",
        ),
      shotId: shotIdSchema,
    }),
    run: ({ db }, { episodeId, pictures, shotId }) => {
      const names = new Map(listCast(db, episodeId).map(({ id, name }) => [id, name]));
      const { edited, saved } = rewriteScenes(db, episodeId, (script) =>
        splitShotByTurns(script, shotId, names, pictures),
      );
      const shots = saved.script?.scenes.flatMap((scene) => scene.shots) ?? [];
      const newShotIds = shots
        .slice(edited.firstIndex, edited.firstIndex + edited.count)
        .map(({ id }) => id);
      // The choice of the old shot is not a choice of its turns: each turn follows its own lines.
      for (const id of newShotIds) {
        setShotVideo(db, id, { onScreen: null });
      }
      return {
        ...saved,
        needsPictures: edited.needsPictures,
        newShotIds,
        script: findScript(db, episodeId) ?? null,
      };
    },
  }),
  "scripts.reviewCoverage": defineCommand({
    description:
      "Check the saved script of an episode against dialogue coverage (helper skill dialogue-coverage): for each shot, who speaks, how many speaker turns it has, whether a new place or time opens on it (the finished video dips to black there), and its issues: two-speakers (two characters speak in one shot: cut it with scripts_splitShotBySpeaker) and no-establishing-shot (a new place or time that does not open on a wide shot). Read only. A script with no issues has one speaker turn in each talking shot. Reaction shots, entrances and exits are for you to check by reading the pictures.",
    effect: "read",
    input: z.object({ episodeId: episodeIdSchema }),
    run: ({ db }, { episodeId }) => {
      mustFindEpisode(db, episodeId);
      const script = findScript(db, episodeId);
      if (!script) {
        throw new Error("This episode has no script yet");
      }
      const names = new Map(listCast(db, episodeId).map(({ id, name }) => [id, name]));
      const shots = reviewCoverage(script, names);
      return { issueCount: shots.reduce((sum, { issues }) => sum + issues.length, 0), shots };
    },
  }),
  "scripts.setSceneFlashback": defineCommand({
    description:
      "Mark or unmark a scene as a flashback, with an optional top caption in the story language (such as 'One year earlier' or 'یک سال قبل'). Keeps script approval and shot ids intact.",
    effect: "write",
    input: z.object({
      caption: z.string().trim().max(TEXT_LENGTHS.flashbackCaption).default(""),
      isFlashback: z.boolean(),
      sceneId: sceneIdSchema,
    }),
    run: ({ db }, { caption, isFlashback, sceneId }) => {
      if (!setSceneFlashback(db, sceneId, { caption, isFlashback })) {
        throw new Error(SCENE_GONE);
      }
      return { caption: isFlashback ? caption : "", isFlashback, sceneId };
    },
  }),
  "scripts.setScenePositions": defineCommand({
    description:
      "Say who is where in one scene of the saved script, so that people keep their places from shot to shot. Use it for a scene with two or more people: list everybody who is there, also those out of frame in a shot, from the viewer's left to right. A good spot says seated or standing, on what, where at the table or in the room, and which way they face. Two or more positions give the scene a main picture of everybody in place. It must be drawn (storyboard_draw with kind scene) and approved before the shots of the scene can be drawn. Shots that have their picture stay as they are until they are drawn again. It keeps the approval of the script, all ids and all saved pictures. The list replaces the old one, and an empty list removes it. Somebody who moves for good needs a new scene with its own positions, not another list for this one.",
    effect: "write",
    input: z.object({
      positions: createPositionsSchema(
        characterIdSchema.describe("The id of a character of this episode"),
      ),
      sceneId: sceneIdSchema,
    }),
    run: ({ db }, { positions, sceneId }) => {
      const episodeId = findEpisodeOfScene(db, sceneId);
      if (!episodeId) {
        throw new Error(SCENE_GONE);
      }
      const cast = new Set(listCast(db, episodeId).map(({ id }) => id));
      if (positions.some(({ characterId }) => !cast.has(characterId))) {
        throw new Error("A position names a character that is not in this episode");
      }
      setScenePositions(db, sceneId, positions);
      return { positions, sceneId };
    },
  }),
  "scripts.setShotFlashback": defineCommand({
    description:
      "Mark or unmark a single shot as a flashback cut-in, with an optional top caption in the story language. Keeps script approval and shot ids intact.",
    effect: "write",
    input: z.object({
      caption: z.string().trim().max(TEXT_LENGTHS.flashbackCaption).default(""),
      isFlashback: z.boolean(),
      shotId: shotIdSchema,
    }),
    run: ({ db }, { caption, isFlashback, shotId }) => {
      if (!setShotFlashback(db, shotId, { caption, isFlashback })) {
        throw new Error(SHOT_GONE);
      }
      return { caption: isFlashback ? caption : "", isFlashback, shotId };
    },
  }),
  "scripts.setShotFraming": defineCommand({
    description:
      "Set framing (wide, medium, closeup, insert), crop focus (cropX, cropY in [0,1], cropZoom in [1,3]), camera motion (static, push_in, punch_in, pan_left, pan_right), or reuseShotId on one shot without redrawing pictures or withdrawing approval.",
    effect: "write",
    input: z
      .object({
        cropX: z.number().min(0).max(1).nullable().optional(),
        cropY: z.number().min(0).max(1).nullable().optional(),
        cropZoom: z.number().min(1).max(3).nullable().optional(),
        framing: z.enum(FRAMINGS).optional(),
        motion: z.enum(MOTIONS).optional(),
        reuseShotId: shotIdSchema.nullable().optional(),
        shotId: shotIdSchema,
      })
      .refine(
        ({ cropX, cropY, cropZoom, framing, motion, reuseShotId }) =>
          cropX !== undefined ||
          cropY !== undefined ||
          cropZoom !== undefined ||
          framing !== undefined ||
          motion !== undefined ||
          reuseShotId !== undefined,
        "Give at least one framing field: framing, cropX, cropY, cropZoom, motion, or reuseShotId",
      ),
    run: ({ db }, { shotId, ...update }) => {
      if (update.reuseShotId === shotId) {
        throw new Error("A shot cannot reuse its own picture");
      }
      if (!setShotFraming(db, shotId, update)) {
        throw new Error(SHOT_GONE);
      }
      return { shotId, ...update };
    },
  }),
  "scripts.setShotSfx": defineCommand({
    description:
      "Set the sound effect triggered on a shot beat: none, whoosh, footsteps, door, or shock. Keeps script approval and shot ids intact.",
    effect: "write",
    input: z.object({
      sfx: z.enum(SFX_KINDS),
      shotId: shotIdSchema,
    }),
    run: ({ db }, { sfx, shotId }) => {
      if (!setShotSfx(db, shotId, sfx)) {
        throw new Error(SHOT_GONE);
      }
      return { sfx, shotId };
    },
  }),
};
