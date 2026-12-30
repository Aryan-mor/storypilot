import { listStoryLooks } from "@packages/db/characters/look-query";
import { listCast } from "@packages/db/characters/query";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { Language } from "@packages/db/episodes/languages";
import { describeEpisode } from "@packages/db/episodes/query";
import type { Episode } from "@packages/db/episodes/table";
import { listEpisodePlaces } from "@packages/db/places/query";
import { isQuestionEnding, type EpisodeEnding } from "@packages/db/scripts/endings";
import { findScript, saveScript, type ScriptContent } from "@packages/db/scripts/query";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { mustFindStory } from "../stories/must-find-story";
import { mustOriginalLanguage } from "../stories/story-languages";
import { keepShotChoices } from "../takes/shot-choices";
import { peopleOf } from "./cast";
import { keepOrDropVersions, snapshotVersions } from "./keep-versions";

/** What a script is written from. */
export interface ScriptWish {
  /** Missing means a question, which is how every older script ends. */
  ending?: EpisodeEnding;
  idea: string;
  language?: Language;
}

const withEnding = (wish: ScriptWish, script: ScriptContent): ScriptContent => {
  const ending = wish.ending ?? script.ending ?? "question";
  if (isQuestionEnding(ending)) {
    return { ...script, ending, teaser: "" };
  }
  if (ending === "to_be_continued") {
    return { ...script, ending, options: [], question: "" };
  }
  return { ...script, ending, options: [], question: "", teaser: "" };
};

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
  const language = wish.language ?? mustOriginalLanguage(mustFindStory(db, episode.storyId));
  describeEpisode(db, episodeId, { idea: wish.idea, language });
  const saved = keepShotChoices(findScript(db, episodeId), withEnding(wish, script));
  const before = snapshotVersions(db, episodeId);
  saveScript(db, episodeId, saved);
  keepOrDropVersions(db, episodeId, before, saved);
};
