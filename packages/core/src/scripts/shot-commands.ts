import { z } from "zod";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { findScript, type SavedShot, type Script } from "@packages/db/scripts/query";
import { shotIdSchema, type ShotId } from "@packages/db/scripts/script-id";
import { defineCommand } from "../define-command";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { readCast } from "./cast";
import { keepScript } from "./keep-script";
import { resolveLooks } from "./known-looks";
import { scriptSchema } from "./script-commands";

const shotFields = scriptSchema.in.shape.scenes.element.shape.shots.element.shape;

const changeSchema = z.object(shotFields).partial();

/** The scenes of a script with the given fields of one shot replaced. */
const withShot = (script: Script, shotId: ShotId, change: z.output<typeof changeSchema>) => {
  const changed = ({ id, ...shot }: SavedShot) =>
    id === shotId ? { ...shot, ...change } : { ...shot };
  if (!script.scenes.some(({ shots }) => shots.some(({ id }) => id === shotId))) {
    throw new Error("The script has no shot with this id. Read it again with scripts_get");
  }
  return script.scenes.map(({ place, shots, time }) => ({
    place,
    shots: shots.map(changed),
    time,
  }));
};

export const SHOT_COMMANDS = {
  "scripts.saveShot": defineCommand({
    description:
      "Change one shot of the saved script of an episode without sending the whole script: its picture, motion, characters or lines. Give only what changes, and a list replaces the old list. Like scripts_save it withdraws the user's approval of the script, and every part gets a new id, so read the ids again. A shot whose picture would be drawn from the same words keeps its picture. Characters and speakers are ids of the episode, and a look is named as in scripts_get. Before you change a shot, read help_get with topic script: the director rules and the self-check.",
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
      const { ending, hook, looks, options, places, question } = script;
      const next = { ending, hook, looks, options, places, question };
      const resolved = resolveLooks(readCast(db, episodeId), {
        ...next,
        scenes: withShot(script, shotId, change),
      });
      keepScript(db, episodeId, { ending, idea, language }, resolved);
      return { idea, language, script: findScript(db, episodeId) ?? null };
    },
  }),
};
