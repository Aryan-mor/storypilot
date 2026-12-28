import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { insertEpisode } from "@packages/db/episodes/query";
import { pictureNameSchema } from "@packages/db/pictures/picture-name";
import { listPlaces } from "@packages/db/places/query";
import { insertProject } from "@packages/db/projects/query";
import { approveScript, findScript, saveScript } from "@packages/db/scripts/query";
import { insertStory } from "@packages/db/stories/query";
import { approveEpisodePicture, saveEpisodePicture } from "@packages/db/storyboard/query";
import { approveEpisodeScript } from "../scripts/write-script";
import { adoptOldPlaces } from "./adopt-places";
import { readStoryboard } from "./storyboard";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");

/** Keys that the app really used before there was a library. They must stay the same. */
const OLD = {
  bakery: "746ae422fa1436a7389a19fe0a9f33c77d672875ab94d8001b8605575adbb910",
  burnt: "976553796a817e94ddc84e4ca27bd0d252fb15014cdcb2864b3db0b0329eabe2",
  shot: "287cdabfa22392ea886d84c2736398fdbe36d7e1d10c4997a9be1cc72479cd10",
};
const [BAKERY, BURNT, SHOT] = [
  "11111111-1111-4111-8111-111111111111.jpg",
  "22222222-2222-4222-8222-222222222222.jpg",
  "33333333-3333-4333-8333-333333333333.jpg",
].map((name) => pictureNameSchema.parse(name));

let db: Database;
let episodeId: EpisodeId;

const scriptId = () => {
  const id = findScript(db, episodeId)?.id;
  if (!id) {
    throw new Error("There is no script");
  }
  return id;
};

const shot = (picture: string) => ({
  characters: [],
  lines: [{ speaker: null, style: "calm", text: "..." }],
  motion: "static" as const,
  picture,
});

beforeEach(() => {
  db = openDatabase(":memory:", MIGRATIONS);
  episodeId = insertEpisode(db, insertStory(db, insertProject(db, "Shop").id, "Letter").id).id;
  saveScript(db, episodeId, {
    hook: "A fire",
    looks: [],
    options: ["Stay", "Run"],
    places: [
      { description: "A red door", name: "bakery" },
      { changedFrom: "bakery", description: "A black door", name: "burnt bakery" },
      { description: "Narrow", name: "street" },
    ],
    question: "What now?",
    scenes: [
      { place: "bakery", shots: [shot("An empty counter")], time: "dawn" },
      { place: "burnt bakery", shots: [shot("Smoke")], time: "noon" },
    ],
  });
  for (const [key, picture] of [
    [OLD.bakery, BAKERY],
    [OLD.burnt, BURNT],
    [OLD.shot, SHOT],
  ] as const) {
    if (picture) {
      saveEpisodePicture(db, episodeId, key, picture);
      approveEpisodePicture(db, episodeId, key, picture);
    }
  }
});

afterEach(() => {
  closeDatabase(db);
});

const expectMoved = (): void => {
  expect(listPlaces(db)).toMatchObject([
    { drawnFrom: null, name: "bakery", picture: BAKERY },
    { drawnFrom: BAKERY, name: "burnt bakery", picture: BURNT },
    { approvedAt: null, name: "street", picture: null },
  ]);
  const { places, shots } = readStoryboard(db, episodeId);
  expect(places.map(({ isReady }) => isReady)).toEqual([true, true, false]);
  expect(shots).toMatchObject([{ isReady: true, picture: SHOT }, { picture: null }]);
};

it("moves the places of an approved script with their pictures, only once", () => {
  approveScript(db, episodeId, scriptId());
  adoptOldPlaces(db);
  expectMoved();
  adoptOldPlaces(db);
  expectMoved();
});

it("leaves a script alone that still waits for the user, and moves its pictures afterwards", () => {
  adoptOldPlaces(db);
  expect(listPlaces(db)).toEqual([]);
  approveEpisodeScript(db, episodeId, scriptId());
  expectMoved();
});

it("puts the new places into the world of the story", () => {
  const story = insertStory(db, insertProject(db, "Cave").id, "Demon", "anime");
  episodeId = insertEpisode(db, story.id).id;
  saveScript(db, episodeId, {
    hook: "Eyes",
    looks: [],
    options: ["Stay", "Run"],
    places: [{ description: "Dark", name: "cave" }],
    question: "What now?",
    scenes: [{ place: "cave", shots: [shot("Two eyes")], time: "night" }],
  });
  approveEpisodeScript(db, episodeId, scriptId());
  expect(listPlaces(db)).toMatchObject([{ name: "cave", world: "anime" }]);
});
