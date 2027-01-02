import { desc, eq, inArray } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { looks } from "../characters/table";
import type { Database } from "../database";
import { DEFAULT_ORIGINAL_LANGUAGE, DEFAULT_STORY_LANGUAGES } from "../episodes/languages";
import type { ProjectId } from "../projects/project-id";
import type { MusicTrack, StoryPace, SubtitleStyle } from "../scripts/style-enums";
import { DEFAULT_WORLD, type WorldId } from "../worlds/worlds";
import type { FlowProjectPath, GeminiChatPath } from "./google-paths";
import { storyIdSchema, type StoryId } from "./story-id";
import {
  DEFAULT_LINE_GAP_MS,
  DEFAULT_MAX_SECONDS,
  DEFAULT_MIN_SECONDS,
  DEFAULT_MUSIC_TRACK,
  DEFAULT_PACE,
  DEFAULT_SUBTITLE_STYLE,
  stories,
  storyLooks,
  type Story,
  type StoryLanguages,
} from "./table";

/** Newest first. All stories when no project is given. */
export const listStories = (db: Database, projectId?: ProjectId): Story[] =>
  db
    .select()
    .from(stories)
    .where(projectId && eq(stories.projectId, projectId))
    .orderBy(desc(stories.createdAt), stories.id)
    .all();

export const findStory = (db: Database, id: StoryId): Story | undefined => {
  return db.select().from(stories).where(eq(stories.id, id)).get();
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
    followSpeaker: false,
    geminiChatPath: null,
    id: storyIdSchema.parse(randomUUID()),
    lineGapMs: DEFAULT_LINE_GAP_MS,
    languages: [...chosen.languages],
    originalLanguage: chosen.originalLanguage,
    maxSeconds: DEFAULT_MAX_SECONDS,
    minSeconds: DEFAULT_MIN_SECONDS,
    musicTrack: DEFAULT_MUSIC_TRACK,
    pace: DEFAULT_PACE,
    projectId,
    subtitleStyle: DEFAULT_SUBTITLE_STYLE,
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
export const setStoryLength = (
  db: Database,
  id: StoryId,
  length: { maxSeconds: number; minSeconds: number },
): Story | undefined => db.update(stories).set(length).where(eq(stories.id, id)).returning().get();

export interface StoryStyleUpdate {
  followSpeaker?: boolean | undefined;
  lineGapMs?: number | undefined;
  musicTrack?: MusicTrack | undefined;
  pace?: StoryPace | undefined;
  subtitleStyle?: SubtitleStyle | undefined;
}

/** Updates pace, music, subtitle style, or line gap of a story. Undefined when missing. */
export const setStoryStyle = (
  db: Database,
  id: StoryId,
  style: StoryStyleUpdate,
): Story | undefined => {
  const patch: Partial<
    Pick<Story, "followSpeaker" | "lineGapMs" | "musicTrack" | "pace" | "subtitleStyle">
  > = {};
  if (style.followSpeaker !== undefined) {
    patch.followSpeaker = style.followSpeaker;
  }
  if (style.lineGapMs !== undefined) {
    patch.lineGapMs = style.lineGapMs;
  }
  if (style.musicTrack !== undefined) {
    patch.musicTrack = style.musicTrack;
  }
  if (style.pace !== undefined) {
    patch.pace = style.pace;
  }
  if (style.subtitleStyle !== undefined) {
    patch.subtitleStyle = style.subtitleStyle;
  }
  return db.update(stories).set(patch).where(eq(stories.id, id)).returning().get();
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
