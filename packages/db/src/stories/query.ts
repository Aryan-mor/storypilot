import { desc, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import type { GeminiChatPath } from "@packages/protocol/chat";
import type { FlowProjectPath } from "@packages/protocol/flow-project";
import type { Database } from "../database";
import type { ProjectId } from "../projects/project-id";
import { storyIdSchema, type StoryId } from "./story-id";
import { stories, type Story } from "./table";

/** Newest first. All stories when no project is given. */
export const listStories = (db: Database, projectId?: ProjectId): Story[] =>
  db
    .select()
    .from(stories)
    .where(projectId && eq(stories.projectId, projectId))
    .orderBy(desc(stories.createdAt), stories.id)
    .all();

export const findStory = (db: Database, id: StoryId): Story | undefined =>
  db.select().from(stories).where(eq(stories.id, id)).get();

export const insertStory = (db: Database, projectId: ProjectId, title: string): Story => {
  const story = {
    createdAt: new Date(),
    flowProjectPath: null,
    geminiChatPath: null,
    id: storyIdSchema.parse(randomUUID()),
    idea: null,
    language: null,
    projectId,
    title,
  };
  db.insert(stories).values(story).run();
  return story;
};

/** Undefined when the story does not exist. */
export const renameStory = (db: Database, id: StoryId, title: string): Story | undefined =>
  db.update(stories).set({ title }).where(eq(stories.id, id)).returning().get();

export const setFlowProject = (db: Database, id: StoryId, path: FlowProjectPath): void => {
  db.update(stories).set({ flowProjectPath: path }).where(eq(stories.id, id)).run();
};

export const setGeminiChat = (db: Database, id: StoryId, path: GeminiChatPath): void => {
  db.update(stories).set({ geminiChatPath: path }).where(eq(stories.id, id)).run();
};

export const describeStory = (
  db: Database,
  id: StoryId,
  text: Pick<Story, "idea" | "language">,
): void => {
  db.update(stories).set(text).where(eq(stories.id, id)).run();
};

export const deleteStory = (db: Database, id: StoryId): void => {
  db.delete(stories).where(eq(stories.id, id)).run();
};
