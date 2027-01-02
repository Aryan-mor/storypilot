import path from "node:path";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { Script } from "@packages/db/scripts/query";
import { readPeople } from "../storyboard/storyboard";
import type { SpokenShot } from "./aim-camera";

/** Goes into the key of a video, so that a better camera makes the old video out of date. */
export const FOLLOW_VERSION = "follow-speaker:1";

/** For each shot of the script, who is in its scene and who says each of its lines. */
export const spokenShots = (
  db: Database,
  episodeId: EpisodeId,
  script: Script,
  picturesFolder: string,
): SpokenShot[] => {
  const cast = readPeople(db, episodeId, script);
  const sheetsOfPerson = (id: string): string[] =>
    cast.flatMap(({ characterId, picture }) =>
      characterId === id && picture ? [path.join(picturesFolder, picture)] : [],
    );

  return script.scenes.flatMap((scene) => {
    // Somebody can be in the background of a shot, or sit there without being named by any.
    const inScene = new Set([
      ...scene.shots.flatMap(({ characters }) => characters.map(({ id }) => id)),
      ...scene.positions.map(({ characterId }) => characterId),
    ]);
    const people = [...inScene].map((id) => ({ id, sheets: sheetsOfPerson(id) }));
    return scene.shots.map(({ lines }) => ({
      people,
      speakers: lines.map(({ speaker }) => speaker),
    }));
  });
};

/** What of it changes the video. */
export const spokenWords = (spoken: readonly SpokenShot[]): string[] =>
  spoken.map(({ people, speakers }) =>
    JSON.stringify([
      speakers,
      people.map(({ id, sheets }) => [id, sheets.map((sheet) => path.basename(sheet))]),
    ]),
  );
