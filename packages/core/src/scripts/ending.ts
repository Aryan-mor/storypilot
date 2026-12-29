import type { Database } from "@packages/db/database";
import { listEpisodes } from "@packages/db/episodes/query";
import type { Episode } from "@packages/db/episodes/table";
import { isQuestionEnding } from "@packages/db/scripts/endings";
import { findScript, type SavedShot, type Script } from "@packages/db/scripts/query";
import { NARRATOR, personKey, readCast, type Cast } from "./cast";
import { placeKeyOf, type KnownPlaces } from "./known-places";

const MAX_SHOWN_IDEA = 1500;
const SHOWN_SHOTS = 3;

/** The approved script of the episode before. */
export interface Ending {
  cast: Cast;
  idea: string;
  number: number;
  script: Script;
}

/** Null for a first episode, and while the script of the one before is not approved. */
export const readEnding = (
  db: Database,
  { number, storyId }: Pick<Episode, "number" | "storyId">,
): Ending | null => {
  const before = listEpisodes(db, storyId).findLast((episode) => episode.number < number);
  if (!before) {
    return null;
  }
  const script = findScript(db, before.id);
  if (!script?.approvedAt) {
    return null;
  }
  return {
    cast: readCast(db, before.id),
    idea: before.idea ?? "",
    number: before.number,
    script,
  };
};

const describeShot = (cast: Cast, { lines, picture }: SavedShot): string => {
  const members = [...cast.values()];
  const spoken = lines.map(({ speaker, text }) => {
    const name = members.find(({ id }) => id === speaker)?.name ?? NARRATOR;
    return `${name}: ${text}`;
  });
  return [`- ${picture}`, ...spoken].join("\n  ");
};

/** The last look of everyone who can appear again, under the keys of the new episode. */
const describeLastLooks = (cast: Cast, shots: readonly SavedShot[]): string[] => {
  const seen = shots.flatMap(({ characters }) => characters);
  return [...cast].flatMap(([key, { id }]) => {
    const last = seen.findLast((person) => person.id === id);
    return last ? [`${key} as ${personKey(cast, last)}`] : [];
  });
};

const closeLines = (
  ending: Script["ending"],
  question: string,
  options: readonly string[],
): string[] => {
  if (isQuestionEnding(ending)) {
    return [`Its vote: ${question} (${options.join(" / ")})`];
  }
  if (ending === "end_of_story") {
    return ["That episode was the end of the story."];
  }
  return ["That episode stopped so the story can go on from there."];
};

/** Tells Gemini where the story stands, with the keys of the new episode. */
export const describeEnding = (
  cast: Cast,
  places: KnownPlaces,
  { cast: oldCast, idea, number, script: { ending, options, question, scenes } }: Ending,
): string => {
  const shots = scenes.flatMap((scene) => scene.shots);
  const last = scenes.at(-1);
  const looks = describeLastLooks(cast, shots);
  const close = closeLines(ending, question, options);
  return [
    `Episode ${number} came before this one:`,
    `What happened there: ${idea.slice(0, MAX_SHOWN_IDEA)}`,
    ...(last ? [`It ended in ${placeKeyOf(places, last.place)}, ${last.time}.`] : []),
    ...(looks.length > 0 ? [`Everyone's last look: ${looks.join(", ")}.`] : []),
    `Its last shots:\n${shots
      .slice(-SHOWN_SHOTS)
      .map((shot) => describeShot(oldCast, shot))
      .join("\n")}`,
    ...close,
    "Go on from there. Places and people start as they were at the end, unless what happens now says otherwise.",
  ].join("\n");
};
