import { desc, eq, inArray } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import type { GeminiChatPath } from "@packages/protocol/chat";
import type { FlowProjectPath } from "@packages/protocol/flow-project";
import { looks } from "../characters/table";
import type { Database } from "../database";
import { DEFAULT_ORIGINAL_LANGUAGE, DEFAULT_STORY_LANGUAGES } from "../episodes/languages";
import type { ProjectId } from "../projects/project-id";
import { DEFAULT_WORLD, type WorldId } from "../worlds/worlds";
import { storyIdSchema, type StoryId } from "./story-id";
import { stories, storyLooks, type Story, type StoryLanguages } from "./table";

const readyStory = (story: Story): Story => {
  if (story.languages.length === 0 || !story.languages.includes(story.originalLanguage)) {
    throw new Error(
      `The episodes of "${story.title}" do not agree on one original language. Choose it before opening this story.`,
    );
  }
  return story;
};

/** Newest first. All stories when no project is given. */
export const listStories = (db: Database, projectId?: ProjectId): Story[] =>
  db
    .select()
    .from(stories)
    .where(projectId && eq(stories.projectId, projectId))
    .orderBy(desc(stories.createdAt), stories.id)
    .all()
    .map(readyStory);

export const findStory = (db: Database, id: StoryId): Story | undefined => {
  const story = db.select().from(stories).where(eq(stories.id, id)).get();
  return story ? readyStory(story) : undefined;
};

export const insertStory = (
  db: Database,
  projectId: ProjectId,
  title: string,
  world: WorldId = DEFAULT_WORLD,
  chosen: StoryLanguages = {
    languages: DEFAULT_STORY_LANGUAGES,
    originalLanguage: DEFAULT_ORIGINAL_LANGUAGE,
  },
): Story => {
  const story = {
    createdAt: new Date(),
    flowProjectPath: null,
    geminiChatPath: null,
    id: storyIdSchema.parse(randomUUID()),
    languages: [...chosen.languages],
    originalLanguage: chosen.originalLanguage,
    projectId,
    title,
    world,
  };
  db.insert(stories).values(story).run();
  return story;
};

export const setStoryLanguages = (
  db: Database,
  id: StoryId,
  chosen: StoryLanguages,
): Story | undefined =>
  db
    .update(stories)
    .set({ languages: [...chosen.languages], originalLanguage: chosen.originalLanguage })
    .where(eq(stories.id, id))
    .returning()
    .get();

/** Undefined when the story does not exist. */
export const renameStory = (db: Database, id: StoryId, title: string): Story | undefined =>
  db.update(stories).set({ title }).where(eq(stories.id, id)).returning().get();

export const setFlowProject = (db: Database, id: StoryId, path: FlowProjectPath): void => {
  db.update(stories).set({ flowProjectPath: path }).where(eq(stories.id, id)).run();
};

export const setGeminiChat = (db: Database, id: StoryId, path: GeminiChatPath): void => {
  db.update(stories).set({ geminiChatPath: path }).where(eq(stories.id, id)).run();
};

/** The looks that belong only to this story are deleted too. */
export const deleteStory = (db: Database, id: StoryId): void => {
  db.transaction((tx) => {
    const own = tx.select().from(storyLooks).where(eq(storyLooks.storyId, id)).all();
    // The scripts go first, because a look in a script cannot be deleted.
    tx.delete(stories).where(eq(stories.id, id)).run();
    const lookIds = own.map(({ lookId }) => lookId);
    tx.delete(looks).where(inArray(looks.id, lookIds)).run();
  });
};
