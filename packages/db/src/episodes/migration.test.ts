import { cpSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { listLooks } from "../characters/look-query";
import { listCast, listCharacters, listProjectsOf } from "../characters/query";
import { closeDatabase, openDatabase, type Database } from "../database";
import { findScript } from "../scripts/query";
import { scriptIdSchema } from "../scripts/script-id";
import { findStory } from "../stories/query";
import { storyIdSchema } from "../stories/story-id";
import { listEpisodePictures, readQueue } from "../storyboard/query";
import { listEpisodes, listUsedSheets } from "./query";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../migrations");
const STORY = storyIdSchema.parse("3f0c4b1e-8f3a-4c57-9f0e-2d7b8a6c5e41");
const SCENE = "7c1e2a90-5b4d-4f0e-8a7c-1d2e3f4a5b6c";
const SHOT = "a4d3c2b1-6f5e-4d7c-9b8a-0c1d2e3f4a5b";
const MINA = "5d1f0a7b-2c3e-4f60-8b9a-1c2d3e4f5a6b";
const SAM = "6e2a1b8c-3d4f-4a71-9cab-2d3e4f5a6b7c";
const SCRIPT = scriptIdSchema.parse("0b9f4d5e-3c1a-4c57-9f0e-2d7b8a6c5e41");

const OLD_ROWS = `
INSERT INTO projects (id, name, created_at) VALUES ('p', 'Shop', 1);
INSERT INTO stories (id, project_id, title, created_at, idea, language, gemini_chat_path)
  VALUES ('${STORY}', 'p', 'Letter', 5, 'A baker finds a letter', 'fa', '/app/9b17');
INSERT INTO characters (id, story_id, name, description, outfit, created_at)
  VALUES ('${MINA}', '${STORY}', 'Mina', 'Tall', 'A coat', 1), ('${SAM}', '${STORY}', 'Sam', 'Short', 'A hat', 2);
INSERT INTO character_sheets (character_id, kind, picture, approved_at)
  VALUES ('${MINA}', 'identity', 'face.png', 3), ('${MINA}', 'outfit', 'coat.png', 4);
INSERT INTO scripts (id, story_id, hook, options, question, created_at, approved_at)
  VALUES ('${SCRIPT}', '${STORY}', 'A letter', '["Open","Burn"]', 'What now?', 6, 7);
INSERT INTO script_places (id, script_id, name, description, position)
  VALUES ('pl', '${SCRIPT}', 'bakery', 'Small', 0);
INSERT INTO script_scenes (id, script_id, place_id, position, time)
  VALUES ('${SCENE}', '${SCRIPT}', 'pl', 0, 'dawn');
INSERT INTO script_shots (id, scene_id, motion, picture, position)
  VALUES ('${SHOT}', '${SCENE}', 'static', 'Mina reads', 0);
INSERT INTO shot_characters (shot_id, character_id, position) VALUES ('${SHOT}', '${MINA}', 0);
INSERT INTO shot_lines (shot_id, position, speaker_id, style, text)
  VALUES ('${SHOT}', 0, '${MINA}', 'calm', 'Hi');
INSERT INTO story_pictures (story_id, key, picture, approved_at)
  VALUES ('${STORY}', 'k', 'place.png', 8);
INSERT INTO picture_queue (id, is_warning, problem, story_id)
  VALUES (1, 1, 'Unusual activity', '${STORY}');
`;

let db: Database;
let folder: string;

/** The migrations that came before episodes. */
const copyOldMigrations = (): string => {
  const target = path.join(folder, "migrations");
  const names = readdirSync(MIGRATIONS).toSorted();
  const old = names.slice(
    0,
    names.findIndex((name) => name.endsWith("_episodes")),
  );
  for (const name of old) {
    cpSync(path.join(MIGRATIONS, name), path.join(target, name), { recursive: true });
  }
  return target;
};

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "storypilot-episodes-"));
  const file = path.join(folder, "old.db");
  const old = openDatabase(file, copyOldMigrations());
  old.$client.exec(OLD_ROWS);
  closeDatabase(old);
  db = openDatabase(file, MIGRATIONS);
});

afterEach(() => {
  closeDatabase(db);
  rmSync(folder, { force: true, recursive: true });
});

it("moves the script, the pictures and the queue of a story to its first episode", () => {
  const [episode, ...others] = listEpisodes(db, STORY);
  expect(others).toEqual([]);
  expect(episode).toMatchObject({ idea: "A baker finds a letter", language: "fa", number: 1 });
  expect(findStory(db, STORY)).toMatchObject({ geminiChatPath: "/app/9b17", title: "Letter" });
  if (!episode) {
    throw new Error("The story has no episode");
  }
  expect(findScript(db, episode.id)).toMatchObject({
    approvedAt: new Date(7),
    places: [{ name: "bakery" }],
    scenes: [
      {
        shots: [{ characters: [{ id: MINA, look: null }], lines: [{ speaker: MINA, text: "Hi" }] }],
      },
    ],
  });
  expect(listEpisodePictures(db, episode.id)).toMatchObject([
    { approvedAt: new Date(8), key: "k", picture: "place.png" },
  ]);
  expect(readQueue(db)).toEqual({
    episodeId: episode.id,
    isWarning: true,
    problem: "Unusual activity",
  });
});

it("moves the characters of a story to the library, with the outfit as the first look", () => {
  const [episode] = listEpisodes(db, STORY);
  if (!episode) {
    throw new Error("The story has no episode");
  }
  const [mina, sam] = listCast(db, episode.id);
  expect(listCharacters(db)).toEqual([mina, sam]);
  expect(mina).toMatchObject({ approvedAt: new Date(3), name: "Mina", picture: "face.png" });
  expect(sam).toMatchObject({ approvedAt: null, name: "Sam", picture: null });
  if (!mina || !sam) {
    throw new Error("The characters are gone");
  }
  expect(listProjectsOf(db, mina.id)).toEqual(["p"]);
  expect(listLooks(db, mina.id)).toMatchObject([
    { approvedAt: new Date(4), drawnFrom: "face.png", outfit: "A coat", picture: "coat.png" },
  ]);
  expect(listLooks(db, sam.id)).toMatchObject([{ approvedAt: null, outfit: "A hat" }]);
  expect([...listUsedSheets(db, episode.id).values()]).toEqual(["coat.png"]);
});

it("still enforces the references between tables afterwards", () => {
  expect(() => {
    db.$client.exec("DELETE FROM characters");
  }).toThrow();
});
