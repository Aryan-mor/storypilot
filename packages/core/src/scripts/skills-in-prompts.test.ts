import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { insertCharacter } from "@packages/db/characters/query";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import { chooseCast, insertEpisode } from "@packages/db/episodes/query";
import type { Episode } from "@packages/db/episodes/table";
import { insertProject } from "@packages/db/projects/query";
import { findScript } from "@packages/db/scripts/query";
import { geminiChatPathSchema } from "@packages/db/stories/google-paths";
import { insertStory } from "@packages/db/stories/query";
import type { Story } from "@packages/db/stories/table";
import { createChatWriter, type ChatWriter } from "../chat/chat-writer";
import { createFakeChat, type FakeChatStart } from "../chat/fake-chat-source";
import { runCommand } from "../commands";
import { rewriteVersion } from "./rewrite-version";
import { approveEpisodeScript, changeScript, startScript } from "./write-script";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");
const CHAT = geminiChatPathSchema.parse("/app/9b17");

const ANSWER = {
  hook: "A letter in bread",
  options: ["Read it", "Burn it"],
  places: [{ description: "A small bakery with one window", name: "bakery" }],
  question: "What now?",
  scenes: [
    {
      place: "bakery",
      shots: [
        {
          characters: ["c1"],
          lines: [{ speaker: "c1", style: "quiet", text: "What is this?" }],
          motion: "push_in",
          picture: "Medium shot of Mina at the counter",
        },
      ],
      time: "dawn",
    },
  ],
};

let chat: ChatWriter;
let db: Database;
let episode: Episode;
let starts: FakeChatStart[];
let story: Story;

const lastPrompt = (): string => starts.at(-1)?.task.prompt ?? "";

const reply = (value: unknown): void => {
  const last = starts.at(-1);
  last?.task.target.onOpened(CHAT);
  last?.hooks.onAnswer(JSON.stringify(value));
};

beforeEach(() => {
  db = openDatabase(":memory:", MIGRATIONS);
  story = insertStory(db, insertProject(db, "Shop").id, "Late letter", undefined, {
    languages: ["en", "fa"],
    originalLanguage: "en",
  });
  episode = insertEpisode(db, story.id);
  chooseCast(db, episode.id, [
    insertCharacter(db, { description: "A tall woman", name: "Mina" }).id,
  ]);
  const fake = createFakeChat();
  starts = fake.starts;
  chat = createChatWriter({ onChange: () => undefined, source: () => fake.source });
});

afterEach(() => {
  closeDatabase(db);
});

const write = (): void => {
  startScript({ chat, db }, episode.id, { idea: "A letter", language: "en" });
};

it("gives the writer the enabled skills of the story before the rules", () => {
  write();
  const prompt = lastPrompt();
  expect(prompt).toContain("Helper skills of this story");
  expect(prompt).toContain("Hook: the first 15 seconds");
  expect(prompt).toContain("Pacing: no long silence");
  expect(prompt.indexOf("Helper skills of this story")).toBeLessThan(
    prompt.indexOf("Rules for the story:"),
  );
});

it("leaves out a skill that is off for this story, and a skill of the user is in", () => {
  runCommand({ db }, "helperSkills.setEnabled", {
    enabled: false,
    slug: "hook-first-15-seconds",
    storyId: story.id,
  });
  runCommand({ db }, "helperSkills.create", {
    body: "- Never open on a sunrise.",
    category: "script",
    description: "Openings",
    name: "No sunrise",
    storyId: story.id,
  });
  write();
  expect(lastPrompt()).not.toContain("Hook: the first 15 seconds");
  expect(lastPrompt()).toContain("No sunrise:\n- Never open on a sunrise.");
});

it("tells the writer nothing of skills when all of them are off", () => {
  for (const { slug } of runCommandList()) {
    runCommand({ db }, "helperSkills.setEnabled", { enabled: false, slug });
  }
  write();
  expect(lastPrompt()).not.toContain("Helper skills");
});

it("repeats the skills when the script is changed, and gives a translation the writing skills", () => {
  write();
  reply(ANSWER);
  reply(ANSWER);
  const id = findScript(db, episode.id)?.id;
  if (!id) {
    throw new Error("No script was saved");
  }
  approveEpisodeScript(db, episode.id, id);

  expect(changeScript({ chat, db }, episode.id, "Shorter")).toEqual({ ok: true });
  expect(lastPrompt()).toContain("Hook: the first 15 seconds");

  reply(ANSWER);
  reply(ANSWER);
  approveEpisodeScript(db, episode.id, findScript(db, episode.id)?.id ?? id);
  expect(rewriteVersion({ chat, db }, episode.id, "fa")).toEqual({ ok: true });
  expect(lastPrompt()).toContain("colloquial Persian");
  expect(lastPrompt()).not.toContain("Hook: the first 15 seconds");
});

function runCommandList(): { slug: string }[] {
  const result = runCommand({ db }, "helperSkills.list", {});
  return result.ok && Array.isArray(result.value) ? result.value : [];
}
