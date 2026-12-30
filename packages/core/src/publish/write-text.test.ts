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

const promptOf = (
  ending: "end_of_story" | "question" | "to_be_continued",
  language: "en" | "fa" = "en",
): string => {
  describeEpisode(db, episodeId, {
    idea: language === "fa" ? "نامه" : "A letter",
    language,
  });
  keepScript(
    db,
    episodeId,
    { ending, idea: language === "fa" ? "نامه" : "A letter", language },
    ending === "question"
      ? SCENE
      : {
          ...SCENE,
          ending,
          hook: language === "fa" ? "نامه‌ای در نان" : SCENE.hook,
          options: [],
          question: "",
        },
  );
  let prompt = "";
  const chat: ChatWriter = {
    clear: () => undefined,
    send: (message) => {
      prompt = message.prompt;
      return { ok: true };
    },
    state: () => ({ state: "idle" }),
    stop: () => undefined,
  };
  expect(startText({ chat, db }, episodeId)).toEqual({ ok: true });
  return prompt;
};

it.each(["en", "fa"] as const)(
  "asks a question caption to end with the vote and not to ask for a like in %s",
  (language) => {
    const prompt = promptOf("question", language);
    expect(prompt).toContain("it ends with the vote question");
    expect(prompt).toContain("Do not ask the viewers to like");
    expect(prompt).toContain("commenting a number");
  },
);

it.each([
  ["en", 'For the next episode, comment: "MORE"'],
  ["fa", "برای قسمت بعد کامنت کن: ادامه"],
] as const)(
  "asks a to-be-continued caption to end with the comment invitation in %s",
  (language, invite) => {
    const prompt = promptOf("to_be_continued", language);
    expect(prompt).toContain(`it ends with: ${invite}`);
    expect(prompt).toContain("Do not ask the viewers to like or to vote.");
    expect(prompt).toContain("Do not say that the next episode depends on comments.");
    expect(prompt).not.toContain("Do not ask the viewers to like, comment or vote.");
  },
);

it.each(["en", "fa"] as const)(
  "does not ask an end-of-story caption to like, comment or vote in %s",
  (language) => {
    const prompt = promptOf("end_of_story", language);
    expect(prompt).toContain("Do not ask the viewers to like, comment or vote.");
    expect(prompt).not.toContain("MORE");
    expect(prompt).not.toContain("کامنت کن: ادامه");
  },
);
