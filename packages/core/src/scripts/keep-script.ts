import { listCharacters } from "@packages/db/characters/query";
import type { Database } from "@packages/db/database";
import { saveScript, type ScriptContent } from "@packages/db/scripts/query";
import type { Language } from "@packages/db/stories/languages";
import { describeStory } from "@packages/db/stories/query";
import type { StoryId } from "@packages/db/stories/story-id";
import { mustFindStory } from "../stories/must-find-story";

/** What a script is written from. */
export interface ScriptWish {
  idea: string;
  language: Language;
}

const checkCharacters = (db: Database, storyId: StoryId, { scenes }: ScriptContent): void => {
  const known = new Set(listCharacters(db, storyId).map(({ id }) => id));
  const used = scenes
    .flatMap(({ shots }) => shots)
    .flatMap(({ characters, lines }) => [...characters, ...lines.map(({ speaker }) => speaker)]);
  if (used.some((id) => id !== null && !known.has(id))) {
    throw new Error("The script uses a character that is not in this story");
  }
};

/** Saves a new version together with the idea and the language that it was written from. */
export const keepScript = (
  db: Database,
  storyId: StoryId,
  wish: ScriptWish,
  script: ScriptContent,
): void => {
  mustFindStory(db, storyId);
  checkCharacters(db, storyId, script);
  describeStory(db, storyId, wish);
  saveScript(db, storyId, script);
};
