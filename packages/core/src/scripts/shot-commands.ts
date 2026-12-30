import { z } from "zod";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { MOTIONS } from "@packages/db/scripts/motions";
import {
  findScript,
  setSceneFlashback,
  setShotFlashback,
  setShotFraming,
  setShotSfx,
  type SavedShot,
  type Script,
} from "@packages/db/scripts/query";
import { sceneIdSchema, shotIdSchema, type ShotId } from "@packages/db/scripts/script-id";
import { FRAMINGS, SFX_KINDS } from "@packages/db/scripts/style-enums";
import { defineCommand } from "../define-command";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { SHOT_GONE } from "../problem";
import { readCast } from "./cast";
import { keepScript } from "./keep-script";
import { resolveLooks } from "./known-looks";
import { scriptSchema } from "./script-commands";
import { TEXT_LENGTHS } from "./script-limits";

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
  return script.scenes.map(({ flashbackCaption, isFlashback, place, shots, time }) => ({
    flashbackCaption,
    isFlashback,
    place,
    shots: shots.map(changed),
    time,
  }));
};

export const SHOT_COMMANDS = {
  "scripts.saveShot": defineCommand({
    description:
      "Change one shot of the saved script of an episode without sending the whole script: its picture, motion, characters, lines, framing, crop, flashback or sfx. Give only what changes, and a list replaces the old list. Like scripts_save it withdraws the user's approval of the script, and every part gets a new id, so read the ids again. A shot whose picture would be drawn from the same words keeps its picture. Characters and speakers are ids of the episode, and a look is named as in scripts_get. Before you change a shot, read help_get with topic script: the director rules and the self-check.",
    // The old version is gone for good.
    effect: "delete",
    input: z.object({ ...changeSchema.shape, episodeId: episodeIdSchema, shotId: shotIdSchema }),
    run: ({ db }, { episodeId, shotId, ...change }) => {
      const { idea, language } = mustFindEpisode(db, episodeId);
      const script = findScript(db, episodeId);
      if (!script || idea === null || language === null) {
        throw new Error("This episode has no script yet");
      }
      if (Object.keys(change).length === 0) {
        throw new Error("Give what changes in the shot: picture, motion, characters or lines");
      }
      const { ending, hook, looks, options, places, question, teaser } = script;
      const next = { ending, hook, looks, options, places, question, teaser };
      const resolved = resolveLooks(readCast(db, episodeId), {
        ...next,
        scenes: withShot(script, shotId, change),
      });
      keepScript(db, episodeId, { ending, idea, language }, resolved);
      return { idea, language, script: findScript(db, episodeId) ?? null };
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
