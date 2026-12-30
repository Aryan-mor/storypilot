import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { languageName, type Language } from "@packages/db/episodes/languages";
import { findEpisode, listEpisodes } from "@packages/db/episodes/query";
import { findEpisodeText, listPosts } from "@packages/db/posts/query";
import { findScript } from "@packages/db/scripts/query";
import { findScriptVersion } from "@packages/db/scripts/version-query";
import { listStories } from "@packages/db/stories/query";
import type { StoryId } from "@packages/db/stories/story-id";
import type { Story } from "@packages/db/stories/table";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { mustFindStory } from "./must-find-story";

export const LANGUAGE_NOT_IN_STORY = (language: Language): string =>
  `This story does not use ${languageName(language)}`;

export const ORIGINAL_NOT_CHOSEN =
  "The episodes of this story do not agree on one original language. Choose it in the story's languages first";

/** The original language of a story. Throws while an old story still waits for the user to choose it. */
export const mustOriginalLanguage = (story: Story): Language => {
  if (story.originalLanguage === null) {
    throw new Error(ORIGINAL_NOT_CHOSEN);
  }
  return story.originalLanguage;
};

export const mustStoryLanguage = (story: Story, language: Language): void => {
  if (!story.languages.includes(language)) {
    throw new Error(LANGUAGE_NOT_IN_STORY(language));
  }
};

export const storyOfEpisode = (db: Database, episodeId: EpisodeId): Story => {
  const episode = mustFindEpisode(db, episodeId);
  return mustFindStory(db, episode.storyId);
};

export const mustEpisodeLanguage = (
  db: Database,
  episodeId: EpisodeId,
  language: Language,
): Story => {
  const story = storyOfEpisode(db, episodeId);
  mustStoryLanguage(story, language);
  return story;
};

/** Languages used by any story, original first within each story, then the rest. */
export const languagesInUse = (db: Database): Language[] => {
  const seen = new Set<Language>();
  const ordered: Language[] = [];
  for (const story of listStories(db)) {
    const languages = [
      ...(story.originalLanguage === null ? [] : [story.originalLanguage]),
      ...story.languages.filter((language) => language !== story.originalLanguage),
    ];
    for (const language of languages) {
      if (!seen.has(language)) {
        seen.add(language);
        ordered.push(language);
      }
    }
  }
  return ordered;
};

const episodeHasLanguageWork = (
  db: Database,
  episodeId: EpisodeId,
  language: Language,
  original: Language,
): boolean => {
  if (language === original && findScript(db, episodeId)) {
    return true;
  }
  if (findScriptVersion(db, episodeId, language)) {
    return true;
  }
  if (findEpisodeText(db, episodeId, language)) {
    return true;
  }
  return listPosts(db, episodeId, language).length > 0;
};

export const languageIsUsed = (db: Database, storyId: StoryId, language: Language): boolean => {
  const story = mustFindStory(db, storyId);
  return listEpisodes(db, storyId).some((episode) =>
    episodeHasLanguageWork(db, episode.id, language, mustOriginalLanguage(story)),
  );
};

export const storyHasScript = (db: Database, storyId: StoryId): boolean =>
  listEpisodes(db, storyId).some((episode) => findScript(db, episode.id) !== undefined);

export const mustKnownLanguageInUse = (db: Database, language: Language): void => {
  if (!languagesInUse(db).includes(language)) {
    throw new Error(`No story uses ${languageName(language)}`);
  }
};

export const episodeStoryId = (db: Database, episodeId: EpisodeId): StoryId => {
  const episode = findEpisode(db, episodeId);
  if (!episode) {
    throw new Error("This episode no longer exists");
  }
  return episode.storyId;
};
