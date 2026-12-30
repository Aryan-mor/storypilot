import { and, eq } from "drizzle-orm";
import type { Database } from "../database";
import type { Language } from "../episodes/languages";
import { DEFAULT_FOLLOW_TEXTS } from "./follow-text";
import type { StoryId } from "./story-id";
import { storyFollowTexts } from "./table";

export interface FollowTexts {
  en: string;
  fa: string;
}

const savedFollowText = (db: Database, storyId: StoryId, language: Language): string | undefined =>
  db
    .select()
    .from(storyFollowTexts)
    .where(and(eq(storyFollowTexts.storyId, storyId), eq(storyFollowTexts.language, language)))
    .get()?.text;

/** The follow invite of one language, or the default when none is saved. */
export const followTextOf = (db: Database, storyId: StoryId, language: Language): string =>
  savedFollowText(db, storyId, language) ?? DEFAULT_FOLLOW_TEXTS[language];

/** Both languages, each falling back to its default. */
export const followTextsOf = (db: Database, storyId: StoryId): FollowTexts => ({
  en: followTextOf(db, storyId, "en"),
  fa: followTextOf(db, storyId, "fa"),
});

/** Saves one language's follow invite. Pictures and scripts stay as they are. */
export const setFollowText = (
  db: Database,
  storyId: StoryId,
  language: Language,
  text: string,
): FollowTexts => {
  db.insert(storyFollowTexts)
    .values({ language, storyId, text })
    .onConflictDoUpdate({
      set: { text },
      target: [storyFollowTexts.storyId, storyFollowTexts.language],
    })
    .run();
  return followTextsOf(db, storyId);
};
