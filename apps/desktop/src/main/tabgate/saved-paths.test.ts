import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { chatOf } from "@packages/core/chat/story-chat";
import { libraryPictureProject } from "@packages/core/library/library-picture-project";
import type { PictureTask } from "@packages/core/pictures/picture-source";
import { storyPictureProject } from "@packages/core/stories/picture-project";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import { insertEpisode } from "@packages/db/episodes/query";
import { findLibraryProject, setLibraryProject } from "@packages/db/library/query";
import { insertProject } from "@packages/db/projects/query";
import { flowProjectPathSchema, geminiChatPathSchema } from "@packages/db/stories/google-paths";
import { findStory, insertStory, setFlowProject, setGeminiChat } from "@packages/db/stories/query";
import { startStandIn, type StandIn } from "@packages/services/tabgate/stand-in";
import { createTabgateChatSource } from "./tabgate-chat-source";
import { createTabgateJobs } from "./tabgate-jobs";
import { createTabgatePictureSource } from "./tabgate-picture-source";
import { standInConnection } from "./test-connection";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../../../packages/db/migrations");
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
const PICTURE = { data: [{ b64Json: Buffer.from(PNG).toString("base64") }] };
const ANSWER = { choices: [{ message: { content: "Hello" } }] };
const STORY_PROJECT = flowProjectPathSchema.parse("/project/story-1");
const LIBRARY_PROJECT = flowProjectPathSchema.parse("/project/library-1");
const CHAT = geminiChatPathSchema.parse("/app/9b17");

/** The other packages run their tests at the same time. */
const PATIENCE = { timeout: 5000 };

let db: Database;
let folder: string;
let standIn: StandIn;

/** The data that the app before tabgate left behind. */
const writeOldData = (file: string) => {
  const old = openDatabase(file, MIGRATIONS);
  const story = insertStory(old, insertProject(old, "Shop").id, "Late letter", undefined, {
    languages: ["en"],
    originalLanguage: "en",
  });
  const episode = insertEpisode(old, story.id);
  setFlowProject(old, story.id, STORY_PROJECT);
  setGeminiChat(old, story.id, CHAT);
  setLibraryProject(old, LIBRARY_PROJECT);
  closeDatabase(old);
  return { episode, storyId: story.id };
};

const tools = () => ({
  accounts: () => [],
  connection: () => standInConnection(standIn.address),
  jobs: createTabgateJobs(new AbortController().signal),
  retryMs: 1,
});

const draw = async (target: PictureTask["target"]): Promise<void> => {
  const onFile = vi.fn();
  const request = { prompt: "A boat", shape: "9:16", size: "2k" } as const;
  createTabgatePictureSource(tools()).start(
    { references: [], request, target },
    { onFailed: vi.fn(), onFile, onStep: vi.fn() },
  );
  await vi.waitFor(() => {
    expect(onFile).toHaveBeenCalledOnce();
  }, PATIENCE);
};

/** As tabgate reads it. */
const projectBody = (path: string) => Object.fromEntries([["flow_project", path]]);

const sentProjects = () =>
  standIn.calls
    .filter(({ method }) => method === "PUT")
    .map(({ body, path: at }) => [at.split("/").at(-1), JSON.parse(body) as unknown]);

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "storypilot-saved-paths-"));
  standIn = await startStandIn();
});

afterEach(async () => {
  closeDatabase(db);
  await standIn.close();
  await rm(folder, { force: true, recursive: true });
});

it("sends the saved project and chat of an existing database to tabgate, and keeps them", async () => {
  const file = path.join(folder, "old.db");
  const { episode, storyId } = writeOldData(file);
  db = openDatabase(file, MIGRATIONS);
  standIn.jobs.push(
    { flowProject: STORY_PROJECT, result: PICTURE },
    { flowProject: LIBRARY_PROJECT, result: PICTURE },
    { geminiChat: CHAT, result: ANSWER },
  );

  await draw(storyPictureProject(db, storyId));
  await draw(libraryPictureProject(db));
  const onAnswer = vi.fn();
  createTabgateChatSource(tools()).start(
    { previous: [], prompt: "Write", target: chatOf(db, episode) },
    { onAnswer, onFailed: vi.fn(), onStep: vi.fn() },
  );
  await vi.waitFor(() => {
    expect(onAnswer).toHaveBeenCalledOnce();
  }, PATIENCE);

  expect(sentProjects()).toEqual([
    [`storypilot-story-${storyId}`, projectBody(STORY_PROJECT)],
    ["storypilot-library", projectBody(LIBRARY_PROJECT)],
  ]);
  const chats = standIn.calls.flatMap(({ headers }) => headers["x-tabgate-chat"] ?? []);
  expect(chats).toEqual([CHAT]);
  expect(findStory(db, storyId)).toMatchObject({
    flowProjectPath: STORY_PROJECT,
    geminiChatPath: CHAT,
  });
  expect(findLibraryProject(db)).toBe(LIBRARY_PROJECT);
});
