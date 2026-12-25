import { listStoryLooks } from "@packages/db/characters/look-query";
import { listCast } from "@packages/db/characters/query";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { Language } from "@packages/db/episodes/languages";
import { describeEpisode } from "@packages/db/episodes/query";
import type { Episode } from "@packages/db/episodes/table";
import { listEpisodePlaces } from "@packages/db/places/query";
import { saveScript, type ScriptContent } from "@packages/db/scripts/query";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { peopleOf } from "./cast";

/** What a script is written from. */
export interface ScriptWish {
  idea: string;
  language: Language;
}

const checkCharacters = (db: Database, episodeId: EpisodeId, script: ScriptContent): void => {
  const known = new Set(listCast(db, episodeId).map(({ id }) => id));
  if ([...peopleOf(script)].some((id) => !known.has(id))) {
    throw new Error("The script uses a character that is not in this episode");
  }
};

/** The user can delete a look while Gemini writes. */
const checkLooks = (db: Database, { storyId }: Episode, { looks }: ScriptContent): void => {
  const isGone = looks.some(
    ({ characterId, lookId }) =>
      lookId && !listStoryLooks(db, characterId, storyId).some(({ id }) => id === lookId),
  );
  if (isGone) {
    throw new Error("The script uses a look that is not in this story");
  }
};

/** The user can change the places of the episode while Gemini writes. */
const checkPlaces = (db: Database, episodeId: EpisodeId, { places }: ScriptContent): void => {
  const known = new Set(listEpisodePlaces(db, episodeId).map(({ id }) => id));
  if (places.some(({ placeId }) => placeId && !known.has(placeId))) {
    throw new Error("The script uses a place that is not in this episode");
  }
};

/** Saves a new version together with the idea and the language that it was written from. */
export const keepScript = (
  db: Database,
  episodeId: EpisodeId,
  wish: ScriptWish,
  script: ScriptContent,
): void => {
  const episode = mustFindEpisode(db, episodeId);
  checkCharacters(db, episodeId, script);
  checkLooks(db, episode, script);
  checkPlaces(db, episodeId, script);
  describeEpisode(db, episodeId, wish);
  saveScript(db, episodeId, script);
};
