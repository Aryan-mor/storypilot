import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { Language } from "@packages/db/episodes/languages";
import { findScript } from "@packages/db/scripts/query";
import { findScriptVersion } from "@packages/db/scripts/version-query";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { sourceLanguage } from "../scripts/spoken-script";
import { mustFindStory } from "../stories/must-find-story";
import { toPersianDigits } from "./persian-digits";

/** What "Episode 1" says in each language. Add a language here when it joins `LANGUAGES`. */
const EPISODE_LABELS: Record<Language, (number: number) => string> = {
  en: (number) => `Episode ${String(number)}`,
  fa: (number) => `قسمت ${toPersianDigits(number)}`,
};

export const defaultEpisodeLabel = (language: Language, number: number): string =>
  EPISODE_LABELS[language](number);

/** The episode's own hook in its language, or its overlay hook in another one. Empty with neither. */
export const suggestedHook = (db: Database, episodeId: EpisodeId, language: Language): string => {
  if (language === sourceLanguage(db, episodeId)) {
    return findScript(db, episodeId)?.hook ?? "";
  }
  return findScriptVersion(db, episodeId, language)?.hook ?? "";
};

export interface CoverTexts {
  episodeLabel: string;
  hook: string;
  title: string;
}

/** What the cover shows for a text that was never edited. */
export const defaultCoverTexts = (
  db: Database,
  episodeId: EpisodeId,
  language: Language,
): CoverTexts => {
  const episode = mustFindEpisode(db, episodeId);
  const story = mustFindStory(db, episode.storyId);
  return {
    episodeLabel: defaultEpisodeLabel(language, episode.number),
    hook: suggestedHook(db, episodeId, language),
    title: story.title,
  };
};

/** The saved overrides, or the defaults where the user never edited a text. */
export const resolveCoverTexts = (
  db: Database,
  episodeId: EpisodeId,
  language: Language,
  saved: { episodeLabel: string | null; hook: string | null; title: string | null },
): CoverTexts => {
  const fallback = defaultCoverTexts(db, episodeId, language);
  return {
    episodeLabel: saved.episodeLabel ?? fallback.episodeLabel,
    hook: saved.hook ?? fallback.hook,
    title: saved.title ?? fallback.title,
  };
};
