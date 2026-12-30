import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { describeEpisode, insertEpisode } from "@packages/db/episodes/query";
import { insertProject } from "@packages/db/projects/query";
import { insertStory } from "@packages/db/stories/query";
import type { ChatWriter } from "../chat/chat-writer";
import { keepScript } from "../scripts/keep-script";
import { startText } from "./write-text";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");

const SCENE = {
  hook: "A letter",
  looks: [],
  options: ["Open it", "Burn it"],
  places: [{ description: "A small bakery", name: "bakery" }],
  question: "What now?",
  scenes: [
    {
      place: "bakery",
      shots: [
        {
          characters: [],
          lines: [{ speaker: null, style: "calm", text: "A letter came." }],
          motion: "static" as const,
          picture: "A door",
        },
      ],
      time: "dawn",
    },
  ],
};

let db: Database;
let episodeId: EpisodeId;

beforeEach(() => {
  db = openDatabase(":memory:", MIGRATIONS);
  const project = insertProject(db, "Bakery");
  const storyId = insertStory(db, project.id, "The letter").id;
  episodeId = insertEpisode(db, storyId).id;
  describeEpisode(db, episodeId, { idea: "A letter", language: "en" });
});

afterEach(() => {
  closeDatabase(db);
});

const promptOf = (ending: "end_of_story" | "question" | "to_be_continued"): string => {
  keepScript(
    db,
    episodeId,
    { ending, idea: "A letter", language: "en" },
    ending === "question" ? SCENE : { ...SCENE, ending, options: [], question: "" },
  );
  let prompt = "";
  const chat: ChatWriter = {
    send: (message) => {
      prompt = message.prompt;
      return { ok: true };
    },
    state: () => ({ state: "idle" }),
    stop: () => undefined,
    isWarned: () => false,
    warningGone: () => undefined,
  };
  expect(startText({ chat, db }, episodeId)).toEqual({ ok: true });
  return prompt;
};

it("asks a question caption to end with the vote and not to ask for a like", () => {
  const prompt = promptOf("question");
  expect(prompt).toContain("it ends with the vote question");
  expect(prompt).toContain("Do not ask the viewers to like");
  expect(prompt).toContain("commenting a number");
});

it("does not ask a question-free caption to like, comment or vote", () => {
  expect(promptOf("to_be_continued")).toContain("Do not ask the viewers to like, comment or vote.");
});
