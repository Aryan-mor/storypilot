import type { Database } from "@packages/db/database";
import { findStory } from "@packages/db/stories/query";
import type { StoryId } from "@packages/db/stories/story-id";
import type { Story } from "@packages/db/stories/table";
import { STORY_GONE } from "../problem";

export const mustFindStory = (db: Database, id: StoryId): Story => {
  const story = findStory(db, id);
  if (!story) {
    throw new Error(STORY_GONE);
  }
  return story;
};
