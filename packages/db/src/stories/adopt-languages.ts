import { z } from "zod";
import type { Database } from "../database";
import { languageSchema, storyLanguage, type Language } from "../episodes/languages";

const storyRowSchema = z.object({
  id: z.string(),
  languages: z.string().nullable(),
  originalLanguage: z.string().nullable(),
  title: z.string(),
});

const episodeRowSchema = z.object({
  id: z.string(),
  language: z.string().nullable(),
  storyId: z.string(),
});

const scriptRowSchema = z.object({
  episodeId: z.string(),
  hook: z.string(),
  question: z.string(),
});

const EXISTING_LANGUAGES: readonly Language[] = ["en", "fa"];

const tableHasColumn = (db: Database, table: string, column: string): boolean =>
  db.$client.prepare("SELECT 1 FROM pragma_table_info(?) WHERE name = ?").get(table, column) !==
  undefined;

const resolvedOf = (
  language: string | null,
  script: { hook: string; question: string } | undefined,
): Language => {
  const known = languageSchema.safeParse(language);
  if (known.success) {
    return known.data;
  }
  const question = script?.question ?? "";
  return storyLanguage(null, question !== "" ? question : (script?.hook ?? ""));
};

const loadEpisodes = (db: Database) =>
  episodeRowSchema
    .array()
    .parse(db.$client.prepare("SELECT id, language, story_id AS storyId FROM episodes").all());

const loadScripts = (db: Database) =>
  scriptRowSchema
    .array()
    .parse(db.$client.prepare("SELECT episode_id AS episodeId, hook, question FROM scripts").all());

const languagesOfStory = (
  storyId: string,
  episodes: readonly z.infer<typeof episodeRowSchema>[],
  scripts: ReadonlyMap<string, z.infer<typeof scriptRowSchema>>,
): Language[] => [
  ...new Set(
    episodes
      .filter((episode) => episode.storyId === storyId)
      .filter((episode) => episode.language !== null || scripts.has(episode.id))
      .map((episode) => resolvedOf(episode.language, scripts.get(episode.id))),
  ),
];

export interface LanguageDisagreement {
  id: string;
  languages: readonly Language[];
  title: string;
}

/** Stories whose episodes do not agree on one original language. */
export const storiesWithDisagreeingLanguages = (db: Database): LanguageDisagreement[] => {
  if (!tableHasColumn(db, "stories", "original_language")) {
    return [];
  }
  const stories = storyRowSchema
    .array()
    .parse(
      db.$client
        .prepare("SELECT id, languages, original_language AS originalLanguage, title FROM stories")
        .all(),
    );
  const episodes = loadEpisodes(db);
  const scripts = new Map(loadScripts(db).map((script) => [script.episodeId, script]));
  return stories.flatMap((story) => {
    const languages = languagesOfStory(story.id, episodes, scripts);
    return languages.length > 1 ? [{ id: story.id, languages, title: story.title }] : [];
  });
};

/**
 * Gives stories that have no languages yet English and Persian, and the original of their episodes.
 * Stories whose episodes disagree keep empty language columns so they can be listed, not guessed.
 */
export const adoptStoryLanguages = (db: Database): void => {
  if (!tableHasColumn(db, "stories", "original_language")) {
    return;
  }
  const disagreements = new Set(storiesWithDisagreeingLanguages(db).map(({ id }) => id));
  const stories = storyRowSchema.array().parse(
    db.$client
      .prepare(
        `SELECT id, languages, original_language AS originalLanguage, title FROM stories
           WHERE languages IS NULL OR original_language IS NULL`,
      )
      .all(),
  );
  const episodes = loadEpisodes(db);
  const scripts = new Map(loadScripts(db).map((script) => [script.episodeId, script]));
  const update = db.$client.prepare(
    "UPDATE stories SET languages = ?, original_language = ? WHERE id = ?",
  );
  for (const story of stories) {
    const [original] = languagesOfStory(story.id, episodes, scripts);
    if (disagreements.has(story.id)) {
      update.run(JSON.stringify(EXISTING_LANGUAGES), null, story.id);
      continue;
    }
    update.run(JSON.stringify(EXISTING_LANGUAGES), original ?? "en", story.id);
  }
};
