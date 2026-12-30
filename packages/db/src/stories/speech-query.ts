import { eq } from "drizzle-orm";
import type { Database } from "../database";
import type { Language } from "../episodes/languages";
import { defaultSpeechMode, type SpeechMode } from "./speech-modes";
import type { StoryId } from "./story-id";
import { storySpeech } from "./table";

/** How the characters speak in the videos of one language of a story. */
export interface LanguageSpeech {
  language: Language;
  mode: SpeechMode;
  /** The language that is heard. Another one than `language` shows that one only as subtitles. */
  spokenIn: Language;
}

/** One for each of these languages, in their order. What the user did not choose has its default. */
export const listSpeech = (
  db: Database,
  storyId: StoryId,
  languages: readonly Language[],
): LanguageSpeech[] => {
  const rows = db.select().from(storySpeech).where(eq(storySpeech.storyId, storyId)).all();
  return languages.map((language) => {
    const row = rows.find((candidate) => candidate.language === language);
    return {
      language,
      mode: row?.mode ?? defaultSpeechMode(language),
      // A language can be taken out of the story later.
      spokenIn: row && languages.includes(row.spokenIn) ? row.spokenIn : language,
    };
  });
};

export const saveSpeech = (
  db: Database,
  storyId: StoryId,
  { language, mode, spokenIn }: LanguageSpeech,
): void => {
  db.insert(storySpeech)
    .values({ language, mode, spokenIn, storyId })
    .onConflictDoUpdate({
      set: { mode, spokenIn },
      target: [storySpeech.storyId, storySpeech.language],
    })
    .run();
};
