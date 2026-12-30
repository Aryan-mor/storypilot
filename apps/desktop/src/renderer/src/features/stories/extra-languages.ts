import { LANGUAGES, type Language } from "@packages/db/episodes/languages";

/** Languages that at least one story uses as a translation. */
export const extraLanguagesOf = (
  stories: readonly { languages: readonly Language[]; originalLanguage: Language | null }[],
): Language[] => {
  const extra = new Set<Language>();
  for (const story of stories) {
    for (const language of story.languages) {
      if (language !== story.originalLanguage) {
        extra.add(language);
      }
    }
  }
  return LANGUAGES.filter((language) => extra.has(language));
};
