import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { insertCharacter } from "../characters/query";
import { closeDatabase, openDatabase, type Database } from "../database";
import { insertEpisode } from "../episodes/query";
import type { Episode } from "../episodes/table";
import { insertProject } from "../projects/query";
import { insertStory } from "../stories/query";
import { findEpisodeOfScene, setScenePositions, type ScenePosition } from "./position-query";
import { findScript, isInScript, saveScript } from "./query";
import { sceneIdSchema } from "./script-id";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../migrations");

let db: Database;
let episode: Episode;
let ida: ScenePosition;
let tom: ScenePosition;

beforeEach(() => {
  db = openDatabase(":memory:", MIGRATIONS);
  episode = insertEpisode(db, insertStory(db, insertProject(db, "Shop").id, "Late letter").id);
  const place = (name: string, side: ScenePosition["side"]): ScenePosition => ({
    characterId: insertCharacter(db, { description: "A person", name }).id,
    side,
    spot: `seated ${side} of the table`,
  });
  ida = place("Ida", "left");
  tom = place("Tom", "right");
});

afterEach(() => {
  closeDatabase(db);
});

const save = (positions?: readonly ScenePosition[]): void => {
  saveScript(db, episode.id, {
    hook: "Now",
    looks: [],
    options: [],
    places: [{ description: "Small", name: "bakery" }],
    question: "",
    scenes: [{ place: "bakery", positions, shots: [], time: "dawn" }],
  });
};

const scene = () => {
  const found = findScript(db, episode.id)?.scenes[0];
  if (!found) {
    throw new Error("There is no scene");
  }
  return found;
};

it("saves the positions of a scene and reads them in order", () => {
  save([tom, ida]);
  expect(scene().positions).toEqual([tom, ida]);
  expect(findEpisodeOfScene(db, scene().id)).toBe(episode.id);
  expect(isInScript(db, ida.characterId)).toBe(true);
});

it("has an empty list for a scene without positions", () => {
  save();
  expect(scene().positions).toEqual([]);
  expect(isInScript(db, ida.characterId)).toBe(false);
});

it("replaces and removes the positions of a scene", () => {
  save([ida, tom]);
  expect(setScenePositions(db, scene().id, [tom])).toBe(true);
  expect(scene().positions).toEqual([tom]);
  expect(setScenePositions(db, scene().id, [])).toBe(true);
  expect(scene().positions).toEqual([]);
});

it("says when the scene does not exist", () => {
  const gone = sceneIdSchema.parse("3f0c4b1e-8f3a-4c57-9f0e-2d7b8a6c5e41");
  expect(setScenePositions(db, gone, [ida])).toBe(false);
});
