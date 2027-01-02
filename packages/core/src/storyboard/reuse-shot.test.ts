import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import { describeEpisode, insertEpisode } from "@packages/db/episodes/query";
import { pictureNameSchema } from "@packages/db/pictures/picture-name";
import { insertProject } from "@packages/db/projects/query";
import { findScript, saveScript } from "@packages/db/scripts/query";
import { insertStory } from "@packages/db/stories/query";
import { approveEpisodePicture, saveEpisodePicture } from "@packages/db/storyboard/query";
import { runCommand } from "../commands";
import { approveEpisodeScript } from "../scripts/write-script";
import { CROPPABLE_LINE } from "./prompts";
import { listDrawable } from "./storyboard";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");

let db: Database;
let folder: string;

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "storypilot-reuse-shot-"));
  db = openDatabase(path.join(folder, "test.db"), MIGRATIONS);
});

afterEach(() => {
  closeDatabase(db);
  rmSync(folder, { force: true, recursive: true });
});

describe("reused shots and style commands", () => {
  it("skips drawing a reused shot, adds croppable guidance to the base shot, and exposes style/shot commands", () => {
    const project = insertProject(db, "P");
    const story = insertStory(db, project.id, "East Lynne");
    const episode = insertEpisode(db, story.id);

    const styleBefore = runCommand({ db }, "stories.getStyle", { id: story.id });
    expect(styleBefore).toEqual({
      ok: true,
      value: {
        followSpeaker: false,
        id: story.id,
        lineGapMs: 150,
        musicTrack: "tense",
        pace: "fast",
        subtitleStyle: "band",
      },
    });

    const styleAfter = runCommand({ db }, "stories.setStyle", {
      id: story.id,
      lineGapMs: 120,
      musicTrack: "orchestra",
      pace: "fast",
      subtitleStyle: "band",
    });
    expect(styleAfter.ok).toBe(true);

    saveScript(db, episode.id, {
      ending: "to_be_continued",
      hook: "She is back",
      looks: [],
      options: [],
      places: [{ description: "A tall hallway with marble floor.", name: "Hallway" }],
      question: "",
      scenes: [
        {
          place: "Hallway",
          shots: [
            {
              characters: [],
              framing: "wide",
              lines: [{ speaker: null, style: "tense", text: "The door opens." }],
              motion: "push_in",
              picture: "Wide shot of the marble hallway.",
            },
            {
              characters: [],
              framing: "closeup",
              lines: [{ speaker: null, style: "urgent", text: "Nobody moves." }],
              motion: "punch_in",
              picture: "Close-up of the doorway.",
              reusePictureOf: 0,
              sfx: "shock",
            },
          ],
          time: "late evening, dim lamp light",
        },
      ],
      teaser: "Who is at the door?",
    });

    const script = findScript(db, episode.id);
    if (!script) {
      throw new Error("Expected saved script");
    }
    approveEpisodeScript(db, episode.id, script.id);

    const scene = script.scenes[0];
    const firstShot = scene?.shots[0];
    const secondShot = scene?.shots[1];
    if (!scene || !firstShot || !secondShot) {
      throw new Error("Expected two shots");
    }

    expect(
      runCommand({ db }, "scripts.setSceneFlashback", {
        caption: "یک سال قبل",
        isFlashback: true,
        sceneId: scene.id,
      }).ok,
    ).toBe(true);
    expect(
      runCommand({ db }, "scripts.setShotFlashback", {
        caption: "دو سال قبل",
        isFlashback: true,
        shotId: secondShot.id,
      }).ok,
    ).toBe(true);
    expect(
      runCommand({ db }, "scripts.setShotFraming", {
        cropX: 0.4,
        cropY: 0.3,
        cropZoom: 1.8,
        framing: "closeup",
        motion: "punch_in",
        shotId: secondShot.id,
      }).ok,
    ).toBe(true);
    expect(
      runCommand({ db }, "scripts.setShotSfx", { sfx: "whoosh", shotId: secondShot.id }).ok,
    ).toBe(true);

    // Approve place picture so shot 1 becomes drawable
    const itemsBefore = listDrawable(db, episode.id);
    const placeItem = itemsBefore.find(({ kind }) => kind === "place");
    const shot1Before = itemsBefore.find(({ id }) => id === firstShot.id);
    const shot2Before = itemsBefore.find(({ id }) => id === secondShot.id);
    expect(placeItem).toBeDefined();
    expect(shot1Before?.drawing).toBeNull(); // place not approved yet
    expect(shot2Before?.drawing).toBeNull();
    expect(shot2Before?.waitingFor).toBe("Approve Shot 1 first");

    // Directly approve place and shot 1 to test shot 2 inheriting readiness and picture
    const shot1Pic = pictureNameSchema.parse("11111111-1111-4111-8111-111111111111.png");
    if (placeItem?.drawing?.kind === "place") {
      // Simulate place approved via db
      db.$client
        .prepare(
          "UPDATE places SET picture = '22222222-2222-4222-8222-222222222222.png', approved_at = 1 WHERE id = ?",
        )
        .run(placeItem.drawing.placeId);
    }
    const itemsWithPlace = listDrawable(db, episode.id);
    const shot1ReadyToDraw = itemsWithPlace.find(({ id }) => id === firstShot.id);
    expect(shot1ReadyToDraw?.drawing?.kind).toBe("shot");
    expect(shot1ReadyToDraw?.drawing?.prompt).toContain(CROPPABLE_LINE);

    if (shot1ReadyToDraw?.drawing?.kind === "shot") {
      saveEpisodePicture(db, episode.id, shot1ReadyToDraw.drawing.key, shot1Pic);
      approveEpisodePicture(db, episode.id, shot1ReadyToDraw.drawing.key, shot1Pic);
    }

    const itemsAfter = listDrawable(db, episode.id);
    const shot2After = itemsAfter.find(({ id }) => id === secondShot.id);
    expect(shot2After?.drawing).toBeNull();
    expect(shot2After?.isReady).toBe(true);
    expect(shot2After?.picture).toBe(shot1Pic);
    expect(shot2After?.waitingFor).toBeNull();

    // Every shot gets a new id, and the reused picture must follow.
    describeEpisode(db, episode.id, { idea: "She returns", language: "en" });
    const saved = runCommand({ db }, "scripts.saveShot", {
      episodeId: episode.id,
      motion: "static",
      shotId: secondShot.id,
    });
    expect(saved.ok).toBe(true);
    const [base, reused] = findScript(db, episode.id)?.scenes[0]?.shots ?? [];
    expect(base?.id).not.toBe(firstShot.id);
    expect(reused).toMatchObject({ motion: "static", reusePictureOf: 0, reuseShotId: base?.id });
    expect(listDrawable(db, episode.id).at(-1)?.picture).toBe(shot1Pic);
  });
});
