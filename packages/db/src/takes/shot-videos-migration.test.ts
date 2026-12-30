import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase, openDatabase, type Database } from "../database";
import { episodeIdSchema } from "../episodes/episode-id";
import { deleteEpisode, findEpisode, insertEpisode, setEpisodeVisuals } from "../episodes/query";
import { copyMigrationsBefore } from "../old-migrations";
import { findEpisodeOfShot, findScript, setShotVideo } from "../scripts/query";
import { shotIdSchema } from "../scripts/script-id";
import { listSpeech, saveSpeech } from "../stories/speech-query";
import { storyIdSchema } from "../stories/story-id";
import { approveTake, deleteTake, insertTake, listEpisodeTakes, listTakeIds } from "./query";
import { takeIdSchema } from "./take-id";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../migrations");
const STORY = storyIdSchema.parse("9b1c2d3e-4f5a-4b6c-8d7e-0f1a2b3c4d5e");
const EPISODE = episodeIdSchema.parse("1b1c2d3e-4f5a-4b6c-8d7e-0f1a2b3c4d5e");
const SHOT = shotIdSchema.parse("2b1c2d3e-4f5a-4b6c-8d7e-0f1a2b3c4d5e");

const SCRIPT = "3b1c2d3e-4f5a-4b6c-8d7e-0f1a2b3c4d5e";
const PLACE = "4b1c2d3e-4f5a-4b6c-8d7e-0f1a2b3c4d5e";
const SCENE = "5b1c2d3e-4f5a-4b6c-8d7e-0f1a2b3c4d5e";

const OLD_ROWS = `
INSERT INTO projects (id, name, created_at) VALUES ('p', 'Shop', 1);
INSERT INTO stories (id, project_id, title, created_at, world, languages, original_language)
  VALUES ('${STORY}', 'p', 'Late letter', 1, 'real', '["en","fa"]', 'en');
INSERT INTO episodes (id, story_id, number, created_at) VALUES ('${EPISODE}', '${STORY}', 1, 1);
INSERT INTO scripts (id, episode_id, created_at, hook, options, question)
  VALUES ('${SCRIPT}', '${EPISODE}', 1, 'Hook', '[]', '');
INSERT INTO script_places (id, script_id, position, name, description)
  VALUES ('${PLACE}', '${SCRIPT}', 0, 'bakery', 'Small');
INSERT INTO script_scenes (id, script_id, place_id, position, time)
  VALUES ('${SCENE}', '${SCRIPT}', '${PLACE}', 0, 'dawn');
INSERT INTO script_shots (id, scene_id, position, motion, picture)
  VALUES ('${SHOT}', '${SCENE}', 0, 'static', 'A letter');
`;

let db: Database;
let folder: string;

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "storypilot-shot-videos-"));
  const file = path.join(folder, "old.db");
  const old = openDatabase(file, copyMigrationsBefore(folder, "_shot_videos"));
  old.$client.exec(OLD_ROWS);
  closeDatabase(old);
  db = openDatabase(file, MIGRATIONS);
});

afterEach(() => {
  closeDatabase(db);
  rmSync(folder, { force: true, recursive: true });
});

describe("videos of shots in the database", () => {
  it("leaves an older episode as it was: pictures, and nothing chosen for its shots", () => {
    expect(findEpisode(db, EPISODE)).toMatchObject({ visuals: "pictures" });
    expect(findScript(db, EPISODE)?.scenes[0]?.shots[0]).toMatchObject({
      movement: "",
      onScreen: null,
      picture: "A letter",
      usesPicture: false,
    });
  });

  it("starts the next episode with the visuals of the one before", () => {
    setEpisodeVisuals(db, EPISODE, "video");
    expect(insertEpisode(db, STORY)).toMatchObject({ number: 2, visuals: "video" });
  });

  it("changes only what is given for a shot", () => {
    expect(findEpisodeOfShot(db, SHOT)).toBe(EPISODE);
    setShotVideo(db, SHOT, { movement: "She blinks" });
    setShotVideo(db, SHOT, { onScreen: { by: "person", speaker: null } });
    setShotVideo(db, SHOT, { usesPicture: true });
    const shot = () => findScript(db, EPISODE)?.scenes[0]?.shots[0];
    expect(shot()).toMatchObject({
      movement: "She blinks",
      onScreen: { by: "person", speaker: null },
      usesPicture: true,
    });
    setShotVideo(db, SHOT, { onScreen: null });
    expect(shot()).toMatchObject({ movement: "She blinks", onScreen: null });
  });

  it("lets the model speak English and the recordings speak the rest, until the user chooses", () => {
    expect(listSpeech(db, STORY, ["en", "fa", "de"])).toEqual([
      { language: "en", mode: "model", spokenIn: "en" },
      { language: "fa", mode: "recording", spokenIn: "fa" },
      { language: "de", mode: "recording", spokenIn: "de" },
    ]);
    saveSpeech(db, STORY, { language: "fa", mode: "recording", spokenIn: "en" });
    expect(listSpeech(db, STORY, ["en", "fa"])[1]).toMatchObject({ spokenIn: "en" });
    // English was taken out of the story.
    expect(listSpeech(db, STORY, ["fa"])[0]).toMatchObject({ spokenIn: "fa" });
  });

  it("keeps one approved take for each shot, and drops them with the episode", () => {
    const id = (first: string) => takeIdSchema.parse(`${first}b1c2d3e-4f5a-4b6c-8d7e-0f1a2b3c4d5e`);
    for (const [index, take] of ["3", "4", "5"].entries()) {
      insertTake(db, {
        createdAt: new Date(index),
        episodeId: EPISODE,
        frames: 97,
        id: id(take),
        key: take === "5" ? "other" : "shot",
        prompt: "She blinks",
        seed: index,
      });
    }
    const approve = (take: string) => {
      const found = listEpisodeTakes(db, EPISODE).find((row) => row.id === id(take));
      if (found) {
        approveTake(db, found);
      }
    };
    const approved = () =>
      listEpisodeTakes(db, EPISODE).flatMap((take) => (take.approvedAt ? [take.id] : []));
    approve("5");
    approve("3");
    approve("4");
    expect(approved()).toEqual([id("4"), id("5")]);
    deleteTake(db, id("4"));
    expect(approved()).toEqual([id("5")]);
    deleteEpisode(db, EPISODE);
    expect(listTakeIds(db)).toEqual([]);
  });
});
