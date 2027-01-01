import { writeFile } from "node:fs/promises";
import path from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { scriptGuide } from "@packages/core/scripts/script-prompt";
import { APP_TOOLS } from "./app-tools";
import { HELP_TOPICS } from "./help/help-topics";
import { createTestApp, PNG, type TestApp } from "./test-app";
import {
  approvePictures,
  approveScript,
  approveSheet,
  approveVoice,
  createStory,
  makeVideo,
  readyToSchedule,
  saveScript,
  scriptOf,
  sheetOf,
  storyboardOf,
  TEXT,
  videoOf,
  voiceOf,
  type Script,
  type Story,
} from "./test-story";

const GONE_ID = "0b9f4d5e-3c1a-4c57-9f0e-2d7b8a6c5e41";
const OTHER_PICTURE = `${GONE_ID}.png`;

interface Job {
  problem?: string;
  state: string;
}

interface Drawing {
  picture: { picture?: string; state: string };
  queue: { isWarning?: boolean; problem?: string; state: string };
}

let app: TestApp;
let story: Story;
const called = new Set<string>();

beforeEach(async () => {
  app = await createTestApp();
  story = await createStory(app);
});

afterEach(async () => {
  for (const name of app.called) {
    called.add(name);
  }
  await app.close();
});

const writingDone = (): Promise<Job> =>
  app.settle<Job>("writing_status", ({ state }) => state === "working");

const publishDone = (): Promise<Job> =>
  app.settle<Job>("publish_status", ({ state }) => state === "working");

const ownFile = async (): Promise<string> => {
  const file = path.join(app.root, "own.png");
  await writeFile(file, PNG.bytes);
  return file;
};

describe("from a new project to a scheduled post", () => {
  it("draws, records, makes the video, schedules it and takes it back", async () => {
    const approval = await readyToSchedule(app, story);
    const { episodeId } = story;
    expect(app.drawings).toHaveLength(4);
    expect(await app.ok("publish_getSchedule")).toEqual({ isConnected: true, posts: [] });

    await app.ok("publish_writeText", { episodeId });
    expect(await app.ok("writing_status")).toMatchObject({ state: "working", subject: "text" });
    app.messages.at(-1)?.hooks.onAnswer(JSON.stringify(TEXT));
    expect(await writingDone()).toMatchObject({ state: "done" });
    expect(await app.ok("publish_getText", { episodeId })).toMatchObject(TEXT);

    expect(await app.ok("publish_schedule", approval)).toMatchObject({ started: true });
    expect(await publishDone()).toEqual({ state: "idle" });
    expect(app.fake.requests).toHaveLength(1);
    const view = await app.ok("publish_get", { episodeId });
    expect(view).toMatchObject({ posts: [{ channelId: "yt", state: "waiting" }] });
    expect(await app.ok("publish_getSchedule")).toMatchObject({ posts: [{ title: "Story" }] });
    expect(await app.ok("publish_refresh", { episodeId })).toMatchObject({ problem: "" });
    expect(await app.ok("publish_refresh")).toMatchObject({ problem: "" });

    await app.ok("publish_takeBack", { channelId: "yt", episodeId, language: "en" });
    expect(app.fake.posts).toEqual([]);
  });

  it("tells the app about each change and about no read", async () => {
    app.onChange.mockClear();
    await app.ok("pictures_status");
    await app.ok("help_get");
    expect(app.onChange).not.toHaveBeenCalled();
    await app.ok("characters_drawSheet", { characterId: story.characterId });
    expect(app.onChange).toHaveBeenCalledTimes(1);
    await app.refused("characters_drawSheet", { characterId: story.characterId });
    expect(app.onChange).toHaveBeenCalledTimes(1);
  });
});

describe("drawing", () => {
  it("draws a look only after the identity sheet, and approves it", async () => {
    const { characterId, episodeId } = story;
    const { id: lookId } = await app.ok<{ id: string }>("looks_create", {
      characterId,
      name: "Apron",
      outfit: "A white apron",
    });
    expect(await app.refused("looks_drawSheet", { lookId })).toBe(
      "Approve the identity sheet first",
    );
    await approveSheet(app, story);
    await app.ok("looks_drawSheet", { lookId, note: "Longer" });
    expect(await app.refused("places_drawPicture", { placeId: GONE_ID })).toContain("place");
    expect(await app.refused("characters_drawSheet", { characterId })).toContain("already drawing");
    await app.deliver();
    const { picture } = await app.ok<Drawing>("pictures_status").then((status) => status.picture);
    await app.ok("looks_approveSheet", { lookId, picture });
    const [character] = await app.ok<{ looks: { approvedAt: string | null }[] }[]>(
      "characters_list",
      { episodeId },
    );
    expect(character?.looks[0]?.approvedAt).not.toBeNull();
  });

  it("draws and approves a place of the library", async () => {
    const { id: placeId } = await app.ok<{ id: string }>("places_create", {
      description: "A harbour with two boats",
      name: "harbour",
    });
    await app.ok("places_drawPicture", { placeId });
    await app.deliver();
    const { picture } = await app.ok<Drawing>("pictures_status").then((status) => status.picture);
    expect(await app.refused("places_approvePicture", { picture: OTHER_PICTURE, placeId })).toBe(
      "This picture was replaced. Look at the new one first",
    );
    await app.ok("places_approvePicture", { picture, placeId });
    await app.ok("places_choosePicture", { picture, placeId });
    const [place] = await app.ok<{ approvedAt: string | null }[]>("places_list");
    expect(place?.approvedAt).toBeNull();
  });

  it("draws the outfit picture of a kind of the user's own world", async () => {
    const { id: worldId } = await app.ok<{ id: string }>("worlds_clone", {
      id: "real",
      name: "My world",
    });
    const worlds =
      await app.ok<
        { id: string; kinds: { id: string; picture: string | null; subject: string }[] }[]
      >("worlds_list");
    const kind = worlds
      .find(({ id }) => id === worldId)
      ?.kinds.find(({ subject }) => subject === "adult");
    const kindId = kind?.id ?? "";
    await app.ok("worlds_drawOutfit", { kindId });
    await app.deliver();
    const { picture } = await app.ok<Drawing>("pictures_status").then((status) => status.picture);
    await app.ok("worlds_chooseOutfit", { kindId, picture });
    expect(await app.refused("worlds_drawOutfit", { kindId: GONE_ID })).not.toBe("");
  });

  it("says why a picture of an episode cannot be drawn", async () => {
    const { episodeId } = story;
    expect(await app.refused("storyboard_draw", { episodeId: GONE_ID })).toBe(
      "This episode no longer exists",
    );
    await saveScript(app, story);
    expect(await app.refused("storyboard_draw", { episodeId })).toContain("Approve");
    expect(await app.refused("storyboard_draw", { episodeId, note: "Darker" })).toContain("itemId");
    expect(app.drawings).toHaveLength(0);
  });

  it("draws a shot of a scene with positions only after its main picture is approved", async () => {
    const { characterId, episodeId } = story;
    const { id: tomId } = await app.ok<{ id: string }>("characters_create", {
      description: "A short man with grey hair",
      episodeId,
      kind: "man",
      name: "Tom",
    });
    await approveSheet(app, { ...story, characterId: tomId });
    await approvePictures(app, story);
    const sceneId = (await scriptOf(app, story)).scenes[0]?.id;
    await app.ok("scripts_setScenePositions", {
      positions: [
        { characterId, side: "left", spot: "standing behind the counter" },
        { characterId: tomId, side: "right", spot: "seated at the window" },
      ],
      sceneId,
    });
    const mainFirst = "Approve the main picture of scene 1 first";
    const [shot] = (await storyboardOf(app, story)).shots;
    expect(shot).toMatchObject({ drawWaitingFor: mainFirst, waitingFor: null });
    const drawShot = { episodeId, itemId: shot?.id };
    expect(await app.refused("storyboard_draw", drawShot)).toBe(mainFirst);

    await app.ok("storyboard_draw", { episodeId, kind: "scene" });
    await app.deliver();
    const [main] = (await storyboardOf(app, story)).scenes;
    expect(main?.id).toBe(sceneId);
    await app.ok("storyboard_approvePictures", {
      episodeId,
      pictures: [{ itemId: sceneId, picture: main?.picture }],
    });

    const [unlocked] = (await storyboardOf(app, story)).shots;
    expect(unlocked).toMatchObject({ drawWaitingFor: null, picture: shot?.picture });
    await app.ok("storyboard_draw", drawShot);
    await app.deliver();
  });

  it("stops the queue", async () => {
    const { episodeId } = story;
    await approveSheet(app, story);
    await approveScript(app, story);
    await app.ok("storyboard_draw", { episodeId });
    expect(await app.ok("pictures_status")).toMatchObject({ queue: { state: "drawing" } });
    expect(await app.refused("pictures_clearQueue")).toContain("Stop it");
    await app.ok("pictures_stop");
    expect(await app.ok("pictures_status")).toEqual({
      picture: { state: "idle" },
      queue: { state: "idle" },
    });
  });

  it("clears a paused queue, but never a warning of Flow", async () => {
    const { episodeId } = story;
    await approveSheet(app, story);
    await approveScript(app, story);
    await app.ok("storyboard_draw", { episodeId });
    app.drawings.at(-1)?.hooks.onFailed("Flow is not open");
    expect(await app.ok("pictures_status")).toMatchObject({ queue: { state: "paused" } });
    await app.ok("pictures_clearQueue");

    await app.ok("storyboard_draw", { episodeId });
    app.drawings.at(-1)?.hooks.onFailed("Unusual activity", true);
    expect(await app.refused("pictures_clearQueue")).toContain("Only the user");
    expect(await app.refused("storyboard_draw", { episodeId })).toContain("warning");
    expect(app.pictures.state()).toMatchObject({ isWarning: true });
  });

  it("shows a saved picture", async () => {
    const picture = await approveSheet(app, story);
    const { content } = await app.call("pictures_view", { picture });
    expect(content).toEqual([
      { data: Buffer.from(PNG.bytes).toString("base64"), mimeType: "image/png", type: "image" },
    ]);
    expect(await app.refused("pictures_view", { picture: OTHER_PICTURE })).toContain(
      "no longer in the pictures folder",
    );
    expect(await app.refused("pictures_view", { picture: "../secret.png" })).not.toBe("");
  });
});

describe("choosing", () => {
  it("takes a picture of the user's computer as a sheet, face or reference", async () => {
    const { characterId } = story;
    const file = await ownFile();
    await app.ok("characters_chooseFacePhoto", { characterId, file });
    await app.ok("characters_chooseSheet", { characterId, file });
    const { approvedAt, picture } = await sheetOf(app, story);
    expect(approvedAt).toBeNull();
    await app.ok("characters_approveSheet", { characterId, picture });
    const { id: lookId } = await app.ok<{ id: string }>("looks_create", {
      characterId,
      name: "Apron",
      outfit: "A white apron",
    });
    await app.ok("looks_chooseReference", { file, lookId });
    await app.ok("looks_chooseSheet", { lookId, picture });
    expect(app.drawings).toHaveLength(0);
  });

  it("explains a picture that cannot be taken", async () => {
    const { characterId } = story;
    const text = path.join(app.root, "notes.txt");
    await writeFile(text, "not a picture");
    const choose = (input: Record<string, string>) =>
      app.refused("characters_chooseSheet", { characterId, ...input });
    expect(await choose({})).toBe("Give either file or picture");
    expect(await choose({ file: text, picture: OTHER_PICTURE })).toBe(
      "Give either file or picture",
    );
    expect(await choose({ file: "own.png" })).toContain("full path");
    expect(await choose({ file: "\\\\server\\share\\own.png" })).toContain("full path");
    expect(await choose({ file: path.join(app.root, "gone.png") })).toContain("no file");
    expect(await choose({ file: text })).toContain("not a PNG");
  });

  it("takes a picture for a shot, and a newer sheet and place into the episode", async () => {
    const { characterId, episodeId } = story;
    await approvePictures(app, story);
    const { places, shots } = await storyboardOf(app, story);
    const [shot] = shots;
    await app.ok("storyboard_choosePicture", {
      episodeId,
      file: await ownFile(),
      itemId: shot?.id,
    });
    expect((await storyboardOf(app, story)).shots[0]?.picture).not.toBe(shot?.picture);
    expect(
      await app.refused("storyboard_choosePicture", {
        episodeId,
        file: await ownFile(),
        itemId: GONE_ID,
      }),
    ).toContain("script has changed");

    const sheet = await approveSheet(app, story);
    await app.ok("storyboard_takeSheet", { characterId, episodeId, lookId: null, picture: sheet });
    const [place] = places;
    expect(
      await app.refused("storyboard_takePlace", {
        episodeId,
        itemId: place?.id,
        picture: OTHER_PICTURE,
      }),
    ).toContain("replaced");
    const library = await app.ok<{ id: string }[]>("places_list", { episodeId });
    const placeId = library[0]?.id ?? "";
    await app.ok("places_choosePicture", { file: await ownFile(), placeId });
    const [changed] = await app.ok<{ picture: string }[]>("places_list", { episodeId });
    await app.ok("places_approvePicture", { picture: changed?.picture, placeId });
    await app.ok("storyboard_takePlace", {
      episodeId,
      itemId: place?.id,
      picture: changed?.picture,
    });
  });

  it.each([
    ["characters_approveSheet", { characterId: GONE_ID, picture: OTHER_PICTURE }, "character"],
    ["looks_approveSheet", { lookId: GONE_ID, picture: OTHER_PICTURE }, "look"],
    ["places_approvePicture", { picture: OTHER_PICTURE, placeId: GONE_ID }, "place"],
    [
      "storyboard_approvePictures",
      { episodeId: GONE_ID, pictures: [{ itemId: GONE_ID, picture: OTHER_PICTURE }] },
      "episode",
    ],
    ["scripts_approve", { episodeId: GONE_ID, scriptId: GONE_ID }, "episode"],
    ["scripts_approveVersion", { episodeId: GONE_ID, language: "fa" }, "episode"],
    [
      "voice_approve",
      { episodeId: GONE_ID, recordings: [{ key: "k", recordingId: GONE_ID }] },
      "episode",
    ],
    [
      "storyboard_takeSheet",
      { characterId: GONE_ID, episodeId: GONE_ID, lookId: null, picture: OTHER_PICTURE },
      "episode",
    ],
    ["voice_record", { episodeId: GONE_ID }, "episode"],
    ["video_make", { episodeId: GONE_ID }, "episode"],
    ["scripts_write", { episodeId: GONE_ID, idea: "A letter", language: "en" }, "episode"],
    ["publish_writeText", { episodeId: GONE_ID }, "episode"],
    ["publish_getChannels", { projectId: GONE_ID }, "project"],
    ["publish_chooseChannels", { channelIds: [], projectId: GONE_ID }, "project"],
  ])("%s says that its %s is gone", async (name, input, what) => {
    expect(await app.refused(name, input)).toBe(`This ${what} no longer exists`);
  });
});

describe("tabgate", () => {
  it("says how it is and what the user has to do, without anything secret", async () => {
    expect(await app.ok("tabgate_status")).toEqual({
      isUsedFor: ["chat", "picture"],
      nextStep: null,
      state: "ready",
      version: "0.2.0",
      warnings: [],
    });
    const secrets = { address: "http://127.0.0.1:1", code: "K7QM", key: "tg_secret" };
    app.tabgate.state = { ...secrets, state: "waiting" };
    const waiting = await app.call("tabgate_status");
    expect(waiting.text).toContain("allow StoryPilot");
    for (const secret of Object.values(secrets)) {
      expect(waiting.text).not.toContain(secret);
    }
    app.tabgate.isUsedFor = [];
    app.tabgate.state = { state: "notRunning" };
    expect(await app.ok("tabgate_status")).toMatchObject({ nextStep: null });
  });

  it("shows a warning that only the user can lift, without the account", async () => {
    app.tabgate.isUsedFor = [];
    app.tabgate.state = {
      state: "warning",
      warnings: [{ message: "Unusual activity for someone@example.com", site: "flow" }],
    };
    const status = await app.ok<{ nextStep: string; warnings: unknown }>("tabgate_status");
    expect(status.warnings).toEqual([{ problem: "Unusual activity for [account]", site: "flow" }]);
    expect(status.nextStep).toContain("Only the user");
  });
});

describe("local video", () => {
  it("says how the engine is and what the user has to do, without the folder", async () => {
    expect(await app.ok("localVideo_status")).toEqual({
      graphicsCard: "NVIDIA GeForce RTX 4070",
      nextStep: null,
      problem: null,
      state: "ready",
      warnings: [],
    });
    app.engine.state = { folder: app.root, problem: "The folder is gone", state: "broken" };
    const broken = await app.call("localVideo_status");
    expect(broken.text).toContain("The folder is gone");
    expect(broken.text).not.toContain(path.basename(app.root));
    app.engine.state = { state: "notConnected" };
    expect((await app.call("localVideo_status")).text).toContain("under Connections");
  });
});

describe("videos of the shots", () => {
  it("has the movements written, which keeps the script approved", async () => {
    const { episodeId } = story;
    await saveScript(app, story);
    expect(await app.refused("takes_writeMovements", { episodeId })).toBe(
      "Approve the script first",
    );
    await approveScript(app, story);
    await app.ok("takes_writeMovements", { episodeId });
    expect(await app.ok("writing_status")).toMatchObject({ subject: "movements" });
    const clip = { movement: "She blinks", speaker: "nobody" };
    app.messages.at(-1)?.hooks.onAnswer(
      JSON.stringify({
        clips: [
          { clip: 1, ...clip },
          { clip: 2, ...clip },
        ],
      }),
    );
    expect(await writingDone()).toMatchObject({ state: "done" });
    const script = await scriptOf(app, story);
    expect(script.approvedAt).not.toBeNull();
    expect(script.scenes[0]?.shots).toMatchObject([
      { movement: "She blinks" },
      { movement: "She blinks" },
    ]);
  });

  it("makes, inspects, approves, deletes and stops shot videos", async () => {
    const { episodeId } = story;
    await approveSheet(app, story);
    await saveScript(app, story);
    await approveScript(app, story);
    await approvePictures(app, story);
    await approveVoice(app, story);

    const realPng = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    );
    const initial = await app.ok<{
      job: Job;
      shots: {
        kind: string;
        picture: string | null;
        shotId: string;
        versions: { language: string | null; waitingFor: string | null }[];
      }[];
    }>("takes_status", { episodeId });
    expect(initial.job).toEqual({ state: "idle" });
    expect(initial.shots).toHaveLength(2);
    for (const shot of initial.shots) {
      if (shot.picture) {
        await writeFile(path.join(app.root, "pictures", shot.picture), realPng);
      }
    }

    const [firstShot] = initial.shots;
    if (!firstShot) {
      throw new Error("Expected first shot");
    }
    const language = firstShot.versions[0]?.language ?? null;
    await app.ok("takes_make", { episodeId, language, shotId: firstShot.shotId });
    const done = await app.settle<{
      job: Job;
      shots: {
        versions: {
          approvedTake: { id: string } | null;
          takes: { id: string; isApproved: boolean }[];
        }[];
      }[];
    }>("takes_status", ({ job }) => job.state === "making", { episodeId });
    expect(done.job).toEqual({ state: "idle" });
    const take = done.shots[0]?.versions[0]?.takes[0];
    if (!take) {
      throw new Error("Expected take");
    }
    expect(take).toMatchObject({ isApproved: false });

    const viewed = await app.call("takes_view", { takeId: take.id });
    expect(viewed.isError).toBe(false);
    expect(viewed.content.filter(({ type }) => type === "image")).toHaveLength(3);

    const approved = await app.ok<{ isApproved: boolean }>("takes_approve", {
      episodeId,
      takeId: take.id,
    });
    expect(approved.isApproved).toBe(true);

    await app.ok("takes_delete", { episodeId, takeId: take.id });
    const afterDelete = await app.ok<{
      shots: { versions: { takes: unknown[] }[] }[];
    }>("takes_status", { episodeId });
    expect(afterDelete.shots[0]?.versions[0]?.takes).toEqual([]);

    await app.ok("takes_stop");
  });

  it("warns about two speakers in one shot, and cuts it on every speaker change", async () => {
    const { characterId, episodeId } = story;
    const { id: tomId } = await app.ok<{ id: string }>("characters_create", {
      description: "A short man with grey hair",
      episodeId,
      kind: "man",
      name: "Tom",
    });
    const line = (speaker: string, text: string) => ({ speaker, style: "calm", text });
    await app.ok("scripts_save", {
      episodeId,
      idea: "A talk",
      language: "en",
      script: {
        hook: "A talk",
        options: ["Open it", "Burn it"],
        places: [{ description: "A small bakery", name: "bakery" }],
        question: "What now?",
        scenes: [
          {
            place: "bakery",
            shots: [
              {
                characters: [{ id: characterId }, { id: tomId }],
                lines: [line(characterId, "Who sent this?"), line(tomId, "I did.")],
                motion: "static",
                picture: "Medium shot. Sara (left) and Tom (right) at the counter",
              },
            ],
            time: "dawn",
          },
        ],
      },
    });
    const statusOf = () =>
      app.ok<{ shots: { kind: string; warning: string | null }[] }>("takes_status", { episodeId });
    const [before] = (await statusOf()).shots;
    expect(before).toMatchObject({ kind: "onCamera" });
    expect(before?.warning).toContain("Tom also speaks in this shot");
    expect(before?.warning).toContain("scripts_splitShotBySpeaker");

    const review = await app.ok<{ issueCount: number; shots: { issues: { code: string }[] }[] }>(
      "scripts_reviewCoverage",
      { episodeId },
    );
    expect(review.issueCount).toBe(1);
    expect(review.shots[0]?.issues).toEqual([expect.objectContaining({ code: "two-speakers" })]);

    const [shot] = (await scriptOf(app, story)).scenes.flatMap(({ shots }) => shots);
    const split = await app.ok<{ needsPictures: boolean; newShotIds: string[] }>(
      "scripts_splitShotBySpeaker",
      { episodeId, shotId: shot?.id },
    );
    expect(split).toMatchObject({
      needsPictures: false,
      newShotIds: [expect.any(String), expect.any(String)],
    });
    const after = (await statusOf()).shots;
    expect(after.map(({ kind, warning }) => [kind, warning])).toEqual([
      ["onCamera", null],
      ["onCamera", null],
    ]);
    expect(await app.ok("scripts_reviewCoverage", { episodeId })).toMatchObject({ issueCount: 0 });
  });

  it("queues, reorders, configures, starts, stops and summarizes render queue runs", async () => {
    const { episodeId } = story;
    const first = await app.ok<{ id: string }>("renderQueue_add", { episodeId, languages: ["en"] });
    const second = await app.ok<{ id: string }>("renderQueue_add", {
      episodeId,
      languages: ["fa"],
    });
    const moved = await app.ok<{ id: string }[]>("renderQueue_move", {
      id: second.id,
      toIndex: 0,
    });
    expect(moved.map(({ id }) => id)).toEqual([second.id, first.id]);
    const removed = await app.ok<{ id: string }[]>("renderQueue_remove", { id: second.id });
    expect(removed.map(({ id }) => id)).toEqual([first.id]);

    const options = await app.ok<{ coolStartTempC: number; screensOffEnabled: boolean }>(
      "renderQueue_setOptions",
      { coolStartTempC: 82 },
    );
    expect(options).toMatchObject({ coolStartTempC: 82, screensOffEnabled: false });

    const blackOn = await app.ok<{ screensOffEnabled: boolean }>("renderQueue_setOptions", {
      screensOffEnabled: true,
    });
    expect(blackOn.screensOffEnabled).toBe(true);
    const blackOff = await app.ok<{ screensOffEnabled: boolean }>("renderQueue_setOptions", {
      screensOffEnabled: false,
    });
    expect(blackOff.screensOffEnabled).toBe(false);

    const after = await app.ok<{ afterAction: string }>("renderQueue_setAfter", {
      afterAction: "nothing",
    });
    expect(after.afterAction).toBe("nothing");

    await app.ok("renderQueue_start", { autoApprove: false });
    const done = await app.settle<{ state: string }>(
      "renderQueue_status",
      ({ state }) => state !== "idle",
    );
    expect(done.state).toBe("idle");
    expect(await app.ok("renderQueue_summary")).toMatchObject({ afterActionTaken: "nothing" });
    await app.ok("renderQueue_stop");
  });
});

describe("writing with the app's AI", () => {
  it("starts, is watched and stops", async () => {
    const { episodeId } = story;
    await app.ok("scripts_write", { episodeId, idea: "A letter", language: "en" });
    expect(await app.ok("writing_status")).toMatchObject({ state: "working", subject: "script" });
    expect(await app.refused("scripts_approve", { episodeId, scriptId: GONE_ID })).toContain(
      "still being written",
    );
    await app.ok("writing_stop");
    expect(await app.ok("writing_status")).toEqual({ state: "idle" });
    expect(await app.refused("scripts_change", { episodeId, notes: "Shorter" })).toContain(
      "no script",
    );
    await saveScript(app, story);
    await app.ok("scripts_change", { episodeId, notes: "Shorter" });
    expect(app.messages).toHaveLength(2);
    expect(await app.refused("publish_writeText", { episodeId })).toContain("already writing");
  });

  it("writes the other language only of an approved script, and approves it", async () => {
    const { episodeId } = story;
    await saveScript(app, story);
    expect(await app.refused("scripts_rewriteVersion", { episodeId, language: "fa" })).toBe(
      "Approve the script first",
    );
    await approveScript(app, story);
    await app.ok("scripts_rewriteVersion", { episodeId, language: "fa" });
    const line = { style: "calm", text: "متن" };
    app.messages
      .at(-1)
      ?.hooks.onAnswer(
        JSON.stringify({ hook: "نامه", lines: [line, line], options: ["یک", "دو"], question: "؟" }),
      );
    expect(await writingDone()).toMatchObject({ state: "done" });
    await app.ok("scripts_approveVersion", { episodeId, language: "fa" });
    expect(await app.ok("scripts_getVersion", { episodeId, language: "fa" })).not.toMatchObject({
      approvedAt: null,
    });
  });

  it("refuses an approval of a script that was replaced", async () => {
    const { episodeId } = story;
    const { id } = await saveScript(app, story);
    await saveScript(app, story);
    expect(await app.refused("scripts_approve", { episodeId, scriptId: id })).toContain("replaced");
  });
});

describe("changing one shot", () => {
  it("changes only that shot, and withdraws the approval like saving the script", async () => {
    const { episodeId } = story;
    await approvePictures(app, story);
    const before = await scriptOf(app, story);
    const shots = before.scenes[0]?.shots ?? [];
    await app.ok("scripts_saveShot", { episodeId, picture: "She tears it", shotId: shots[1]?.id });
    const after = await scriptOf(app, story);
    expect(after.approvedAt).toBeNull();
    expect(after.scenes[0]?.shots.map(({ picture }) => picture)).toEqual([
      "She finds a letter",
      "She tears it",
    ]);
    const [kept, changed] = (await storyboardOf(app, story)).shots;
    expect(kept?.picture).not.toBeNull();
    expect(changed?.picture).toBeNull();
    expect(changed?.waitingFor).toBe("Approve the script first");
  });

  it("explains a shot that cannot be changed", async () => {
    const { episodeId } = story;
    const change = (input: Record<string, unknown>) =>
      app.refused("scripts_saveShot", { episodeId, shotId: GONE_ID, ...input });
    expect(await change({ picture: "x" })).toContain("no script");
    const before = await saveScript(app, story);
    expect(await change({ picture: "x" })).toContain("no shot");
    expect(await change({})).toContain("Give what changes");
    const shotId = before.scenes[0]?.shots[0]?.id;
    expect(await change({ characters: [{ id: GONE_ID }], shotId })).toContain("character");
    expect(await scriptOf(app, story)).toEqual(before);
  });
});

describe("voice and video", () => {
  it("records only an approved script, and stops", async () => {
    const { episodeId } = story;
    await saveScript(app, story);
    expect(await app.refused("voice_record", { episodeId })).toContain("Approve the script");
    await approveScript(app, story);
    app.speech.hold();
    await app.ok("voice_record", { episodeId });
    expect(await app.ok("voice_status")).toMatchObject({ state: "recording" });
    expect(await app.refused("voice_record", { episodeId })).toContain("already recording");
    await app.ok("voice_stop");
    expect(await app.ok("voice_status")).toEqual({ state: "idle" });
    const [part] = await voiceOf(app, story);
    expect(part?.recording).toBeNull();
    expect(
      await app.refused("voice_approve", {
        episodeId,
        recordings: [{ key: part?.key, recordingId: GONE_ID }],
      }),
    ).toContain("replaced");
  });

  it("makes no video before everything is approved, and stops", async () => {
    const { episodeId } = story;
    await saveScript(app, story);
    expect(await app.refused("video_make", { episodeId })).toContain("Approve the script");
    await approvePictures(app, story);
    expect(await app.refused("video_make", { episodeId })).toContain("recordings");
    await approveVoice(app, story);
    app.rendering.hold();
    await app.ok("video_make", { episodeId });
    expect(await app.ok("video_status", { episodeId })).toMatchObject({
      job: { state: "making" },
    });
    await app.ok("video_stop");
    expect((await videoOf(app, story)).video).toBeNull();
  });
});

describe("publishing", () => {
  it("lists and chooses channels", async () => {
    const { projectId } = story;
    expect(await app.ok("publish_getChannels", { projectId })).toMatchObject({
      chosen: [],
      connected: [{ id: "yt" }, { id: "ig" }],
    });
    expect(
      await app.refused("publish_chooseChannels", { channelIds: ["nope"], projectId }),
    ).toContain("no channel with the id nope");
    await app.ok("publish_chooseChannels", { channelIds: ["yt"], projectId });
    app.connection.isConnected = false;
    expect(await app.ok("publish_getChannels", { projectId })).toMatchObject({
      chosen: [{ channelId: "yt" }],
      isConnected: false,
    });
    for (const [name, input] of [
      ["publish_chooseChannels", { channelIds: [], projectId }],
      ["publish_refresh", {}],
    ] as const) {
      expect(await app.refused(name, input)).toContain("Postiz is not connected");
    }
  });

  it("posts nothing that is not current or not approved", async () => {
    const approval = await readyToSchedule(app, story);
    const { episodeId } = story;
    const refusedJob = async (input: Record<string, unknown>): Promise<string> => {
      await app.ok("publish_schedule", input);
      const job = await publishDone();
      expect(job.state).toBe("failed");
      return job.problem ?? "";
    };
    expect(await refusedJob({ ...approval, videoKey: "old" })).toContain("video changed");
    const script = await scriptOf(app, story);
    await app.ok("scripts_saveShot", {
      episodeId,
      picture: "Changed",
      shotId: script.scenes[0]?.shots[0]?.id,
    });
    expect(await refusedJob(approval)).toContain("video changed");

    const past = { channelId: "yt", time: "2020-01-01T00:00:00Z" };
    expect(await app.refused("publish_schedule", { ...approval, channels: [past] })).toContain(
      "time is over",
    );
    const twice = [...approval.channels, ...approval.channels];
    expect(await app.refused("publish_schedule", { ...approval, channels: twice })).toContain(
      "twice",
    );
    const other = [{ channelId: "ig", time: null }];
    expect(await app.refused("publish_schedule", { ...approval, channels: other })).toContain(
      "channels of the project changed",
    );
    app.connection.isConnected = false;
    expect(await app.refused("publish_schedule", approval)).toContain("Postiz is not connected");
    expect(app.fake.requests).toEqual([]);
    expect(app.fake.uploads).toBe(0);
  });

  it("stops before anything is sent", async () => {
    const approval = await readyToSchedule(app, story);
    app.upload.hold();
    await app.ok("publish_schedule", approval);
    expect(await app.ok("publish_status")).toMatchObject({ canStop: true, state: "working" });
    await app.ok("publish_stop");
    app.upload.release();
    expect(await app.ok("publish_status")).toEqual({ state: "idle" });
    expect(app.fake.requests).toEqual([]);
  });

  it("explains a post that cannot be taken back", async () => {
    await makeVideo(app, story);
    const message = await app.refused("publish_takeBack", {
      channelId: "yt",
      episodeId: story.episodeId,
      language: "en",
    });
    expect(message).toBe("There is no such post anymore");
  });
});

describe("languages of a story", () => {
  const makeStory = async (title: string, languages: string[], originalLanguage: string) => {
    const project = await app.ok<{ id: string }>("projects_create", { name: title });
    const story = await app.ok<{ id: string }>("stories_create", {
      languages,
      originalLanguage,
      projectId: project.id,
      title,
    });
    const [episode] = await app.ok<{ id: string }[]>("episodes_list", { storyId: story.id });
    if (!episode) {
      throw new Error("No episode");
    }
    return { episodeId: episode.id, storyId: story.id };
  };

  it("keeps a one-language story to its language in scripts, voice, video and publishing", async () => {
    const { episodeId } = await makeStory("Only English", ["en"], "en");
    for (const [name, input] of [
      ["scripts_getVersion", { language: "de" }],
      ["scripts_write", { idea: "A letter", language: "fa" }],
      ["scripts_rewriteVersion", { language: "fa" }],
      ["scripts_approveVersion", { language: "tr" }],
      ["voice_get", { language: "fa" }],
      ["voice_record", { language: "de" }],
      ["video_status", { language: "fa" }],
      ["video_make", { language: "tr" }],
      ["publish_get", { language: "fa" }],
      ["publish_getText", { language: "de" }],
      ["publish_takeBack", { channelId: "yt", language: "fa" }],
    ] as const) {
      expect([name, await app.refused(name, { episodeId, ...input })]).toEqual([
        name,
        expect.stringMatching(/^This story does not use (German|Persian|Turkish)$/),
      ]);
    }
  });

  it("takes every language of a four-language story, and needs the language to rewrite", async () => {
    const { episodeId, storyId } = await makeStory("Four", ["en", "fa", "de", "tr"], "en");
    expect(await app.ok("stories_list", {})).toContainEqual(
      expect.objectContaining({
        id: storyId,
        languages: ["en", "fa", "de", "tr"],
        originalLanguage: "en",
      }),
    );
    for (const language of ["fa", "de", "tr"]) {
      expect(await app.ok("scripts_getVersion", { episodeId, language })).toBeNull();
      expect(await app.ok("voice_get", { episodeId, language })).toBeInstanceOf(Array);
    }
    expect(await app.refused("scripts_rewriteVersion", { episodeId })).toContain("language");
    expect(await app.refused("scripts_rewriteVersion", { episodeId, language: "de" })).toBe(
      "Approve the script first",
    );
    expect(
      await app.ok("stories_setLanguages", {
        id: storyId,
        languages: ["en", "fa", "de"],
        originalLanguage: "en",
      }),
    ).toMatchObject({ languages: ["en", "fa", "de"] });
    expect(await app.refused("scripts_getVersion", { episodeId, language: "tr" })).toBe(
      "This story does not use Turkish",
    );
  });

  it("lists a story whose original is not chosen, and lets it be chosen", async () => {
    const { episodeId, storyId } = await makeStory("Mixed", ["en", "fa"], "en");
    app.db.$client.prepare("UPDATE stories SET original_language = NULL WHERE id = ?").run(storyId);
    expect(await app.ok("stories_list", {})).toContainEqual(
      expect.objectContaining({ id: storyId, originalLanguage: null }),
    );
    expect(await app.refused("scripts_write", { episodeId, idea: "A letter" })).toContain(
      "do not agree on one original language",
    );
    expect(
      await app.ok("stories_setLanguages", {
        id: storyId,
        languages: ["fa", "en"],
        originalLanguage: "fa",
      }),
    ).toMatchObject({ originalLanguage: "fa" });
  });
});

describe("helper skills", () => {
  interface Skill {
    enabled: boolean;
    slug: string;
    source: string;
  }

  const storyIdOf = async (): Promise<string> => {
    const stories = await app.ok<{ id: string; projectId: string }[]>("stories_list", {});
    return stories.find(({ projectId }) => projectId === story.projectId)?.id ?? "";
  };

  it("lists, reads, writes and switches skills for one story", async () => {
    const storyId = await storyIdOf();
    const builtIn = await app.ok<Skill[]>("helperSkills_list", { category: "hook", storyId });
    expect(builtIn).toMatchObject([
      { enabled: true, slug: "hook-first-15-seconds", source: "builtin" },
    ]);
    expect(await app.ok("helperSkills_get", { slug: "hook-first-15-seconds" })).toMatchObject({
      body: expect.stringContaining("0-3 s") as string,
    });

    const created = await app.ok<Skill>("helperSkills_create", {
      body: "- Open on a face.",
      category: "hook",
      description: "Openings",
      name: "Face first",
    });
    expect(created).toMatchObject({ slug: "face-first", source: "user" });
    await app.ok("helperSkills_setEnabled", {
      enabled: false,
      slug: "hook-first-15-seconds",
      storyId,
    });
    const enabled = await app.ok<Skill[]>("helperSkills_list", {
      category: "hook",
      enabledOnly: true,
      storyId,
    });
    expect(enabled.map(({ slug }) => slug)).toEqual(["face-first"]);
    expect(
      await app.refused("helperSkills_update", { name: "Mine", slug: "hook-first-15-seconds" }),
    ).toContain("cannot be changed");
    await app.ok("helperSkills_update", { body: "- Open on two faces.", slug: "face-first" });
    await app.ok("helperSkills_delete", { slug: "face-first" });
    expect(await app.refused("helperSkills_get", { slug: "face-first" })).toBe(
      "This skill no longer exists",
    );
  });

  it("returns warnings from the import and keeps the script, unless the skill is off", async () => {
    const storyId = await storyIdOf();
    const sequenceScript = {
      continuityBible: { newPlaces: [{ description: "A porch", name: "Porch" }] },
      meta: { ending: "to_be_continued", hook: "She came back.", teaser: "What now?" },
      sequences: [
        {
          characters: [{ clothes: "barefoot in black heels", name: "Sara", position: "left" }],
          durationSec: 9,
          lines: [],
          location: "Porch",
          sequenceId: "S01",
          startFrame: "Sara stands on the porch.",
        },
      ],
    };
    const input = { episodeId: story.episodeId, idea: "Return", sequenceScript };
    const checksOf = async (): Promise<string[]> => {
      const { warnings } = await app.ok<{ warnings: { check: string }[] }>(
        "scripts_importSequences",
        input,
      );
      return warnings.map(({ check }) => check).toSorted();
    };
    expect(await checksOf()).toEqual(["first-line-timing", "wardrobe-conflict"]);
    await app.ok("helperSkills_setEnabled", {
      enabled: false,
      slug: "wardrobe-by-story-day",
      storyId,
    });
    expect(await checksOf()).toEqual(["first-line-timing"]);
  });

  it("saves a cover plan for each language and gives the template", async () => {
    const { episodeId } = story;
    expect(await app.ok("covers_get", { episodeId })).toMatchObject({
      covers: [],
      missingLanguages: ["en", "fa"],
      template: { canvas: { height: 1920, width: 1080 } },
    });
    await app.ok("covers_save", {
      episodeId,
      headline: "She came back tonight",
      imagePrompt: "A woman in shock. No text.",
    });
    expect(await app.ok("covers_get", { episodeId })).toMatchObject({
      covers: [{ badge: "Ep 1", language: "en" }],
      missingLanguages: ["fa"],
    });
    expect(
      await app.refused("covers_save", { episodeId, headline: "Too short", imagePrompt: "x" }),
    ).toContain("Use 3 to 6 words for the headline");
  });
});

describe("help", () => {
  it("is offered to an agent that connects, topic by topic", async () => {
    expect(app.client.getInstructions()).toContain("help_get");
    const topics = await app.ok<{ topic: string }[]>("help_get");
    expect(topics.map(({ topic }) => topic)).toEqual(Object.keys(HELP_TOPICS));
    for (const { topic } of topics) {
      expect(await app.ok("help_get", { topic })).toHaveProperty("text");
    }
    expect(await app.refused("help_get", { topic: "nothing" })).not.toBe("");
  });

  it("has the rules of the app's writer, which saving a script points to", async () => {
    expect(await app.ok("help_get", { topic: "script" })).toHaveProperty("text", scriptGuide());
    const { tools } = await app.client.listTools();
    const saving = tools.filter(({ name }) => /^scripts_save(Shot)?$/.test(name));
    expect(saving).toHaveLength(2);
    for (const { description } of saving) {
      expect(description).toContain("help_get with topic script");
    }
  });

  it("names only tools that exist", async () => {
    const { tools } = await app.client.listTools();
    const names = new Set(tools.map(({ name }) => name));
    const written = [
      app.client.getInstructions() ?? "",
      ...Object.values(HELP_TOPICS).map(({ text }) => text),
      ...tools.map(({ description }) => description ?? ""),
    ].join(" ");
    const mentioned = written.match(
      /\b(?:characters|covers|episodes|help|helperSkills|localVideo|looks|pictures|places|projects|publish|scripts|stories|storyboard|tabgate|takes|video|voice|worlds|writing|scenes|flowVideo)_[a-zA-Z]+/g,
    );
    expect([...new Set(mentioned)].filter((name) => !names.has(name))).toEqual([]);
  });

  it("marks what approves, spends or publishes", async () => {
    const { tools } = await app.client.listTools();
    const risky = tools.filter(({ name }) =>
      /approve|draw|_record|_write|rewrite|_change|schedule$|takeBack/.test(name),
    );
    expect(risky.length).toBeGreaterThan(14);
    for (const { annotations, description, name } of risky) {
      expect([name, annotations?.destructiveHint]).toEqual([name, true]);
      expect([name, description?.includes("only when the user") === true]).toEqual([name, true]);
    }
  });
});

describe("Flow videos", () => {
  interface Scenes {
    queue: { state: string };
    scenes: { id: string; number: number; status: string; videoFile: string | null }[];
  }

  it("sets scenes, asks for the allow flag, makes the clips and takes an own file", async () => {
    await approveSheet(app, story);
    await approveScript(app, story);
    const { episodeId } = story;
    const { script } = await app.ok<{ script: Script }>("scripts_get", { episodeId });
    const frame = path.join(app.root, "frame.png");
    await writeFile(frame, PNG.bytes);
    const shotIds = script.scenes.flatMap(({ shots }) => shots.map(({ id }) => id));

    await app.ok("scenes_set", {
      episodeId,
      scenes: [{ prompt: "She reads", shotIds, startFrame: { file: frame } }],
    });
    await app.refused("flowVideo_make", { episodeId });
    await app.refused("flowVideo_make", { allowCredits: false, episodeId });
    expect(app.flowOrders).toHaveLength(0);

    await app.ok("flowVideo_make", { allowCredits: true, episodeId });
    const made = await app.settle<Scenes>(
      "flowVideo_status",
      ({ queue }) => queue.state === "running",
      { episodeId },
    );

    expect(made.scenes).toMatchObject([{ number: 1, status: "done" }]);
    expect(app.flowOrders).toHaveLength(1);
    const [scene] = (await app.ok<Scenes>("scenes_list", { episodeId })).scenes;
    const own = path.join(app.root, "own.mp4");
    await writeFile(own, "video");
    await app.ok("scenes_attachVideo", { file: own, sceneId: scene?.id });
    await app.ok("flowVideo_stop");
  });
});

afterAll(() => {
  vi.restoreAllMocks();
  expect(APP_TOOLS.map(({ name }) => name).filter((name) => !called.has(name))).toEqual([]);
});
