import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { insertCharacter } from "@packages/db/characters/query";
import { findSheet } from "@packages/db/characters/sheet-query";
import type { Character } from "@packages/db/characters/table";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import { insertProject } from "@packages/db/projects/query";
import { approveScript, findScript, saveScript } from "@packages/db/scripts/query";
import { deleteStory, insertStory } from "@packages/db/stories/query";
import type { StoryId } from "@packages/db/stories/story-id";
import { approveCharacterSheet, startSheet } from "../characters/sheets";
import { createFakeFlow, deliver, PATIENCE, startsOf, type FakeFlow } from "../pictures/fake-flow";
import { createPictureQueue, savedWarning, type PictureQueue } from "./picture-queue";
import { approvePictures, readStoryboard } from "./storyboard";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");

let db: Database;
let flow: FakeFlow;
let folder: string;
let mina: Character;
let queue: PictureQueue;
let storyId: StoryId;

const newQueue = (): PictureQueue =>
  createPictureQueue({ db, folder, onChange: () => undefined, pictures: flow.pictures });

const shot = (picture: string) => ({
  characters: [mina.id],
  lines: [{ speaker: null, style: "calm", text: "..." }],
  motion: "static" as const,
  picture,
});

/** One place with two shots of Mina. */
const writeScript = (second = "Mina reads it"): void => {
  saveScript(db, storyId, {
    hook: "A letter",
    options: ["Open it", "Burn it"],
    places: [{ description: "A small bakery with a red door", name: "bakery" }],
    question: "What now?",
    scenes: [{ place: "bakery", shots: [shot("Mina finds a letter"), shot(second)], time: "dawn" }],
  });
};

const approveTheScript = (): void => {
  const id = findScript(db, storyId)?.id;
  expect(id && approveScript(db, storyId, id)).toBe(true);
};

const board = () => readStoryboard(db, storyId);

const approveAll = (kind: "places" | "shots"): void => {
  for (const { id, picture } of board()[kind]) {
    if (picture) {
      approvePictures(db, storyId, [{ itemId: id, picture }]);
    }
  }
};

const nextStart = async (count: number) => {
  await vi.waitFor(() => {
    expect(startsOf(flow)).toHaveLength(count);
  }, PATIENCE);
  return startsOf(flow).at(-1);
};

const approveOutfit = async (): Promise<void> => {
  for (const kind of ["identity", "outfit"] as const) {
    const sheet = { characterId: mina.id, kind };
    await startSheet({ db, folder, pictures: flow.pictures }, sheet);
    await deliver(flow);
    const picture = findSheet(db, mina.id, kind)?.picture;
    if (picture) {
      approveCharacterSheet(db, sheet, picture);
    }
  }
  flow.orders.length = 0;
};

/** The place is drawn and approved, so the shots can be drawn. */
const drawThePlace = async (): Promise<void> => {
  expect(await queue.draw(storyId)).toEqual({ ok: true });
  await deliver(flow);
  approveAll("places");
  flow.orders.length = 0;
};

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "storypilot-queue-"));
  db = openDatabase(":memory:", MIGRATIONS);
  storyId = insertStory(db, insertProject(db, "Shop").id, "Letter").id;
  mina = insertCharacter(db, storyId, {
    description: "A tall woman, 40",
    name: "Mina",
    outfit: "A green coat",
  });
  flow = createFakeFlow(folder);
  queue = newQueue();
  writeScript();
});

afterEach(async () => {
  queue.close();
  closeDatabase(db);
  await rm(folder, { force: true, recursive: true });
});

describe("picture queue", () => {
  it("draws nothing before the user approved the script", async () => {
    expect(await queue.draw(storyId)).toMatchObject({ ok: false });
    expect(board().places[0]?.waitingFor).toBe("Approve the script first");
    expect(queue.state()).toEqual({ state: "idle" });
  });

  it("draws the shots from the approved outfit sheets and place, one after another", async () => {
    approveTheScript();
    await approveOutfit();
    expect(board().shots[0]?.waitingFor).toBe('Approve the picture of the place "bakery" first');
    await drawThePlace();
    expect(queue.state()).toEqual({ state: "idle" });

    expect(await queue.draw(storyId)).toEqual({ ok: true });
    const first = await nextStart(1);
    expect(first).toMatchObject({ request: { shape: "9:16" } });
    expect(first?.references).toHaveLength(2);
    expect(first?.request.prompt).toContain("Mina: face, body, hair and clothing from Image 1.");
    expect(queue.state()).toMatchObject({ state: "drawing", title: "Shot 1" });
    await deliver(flow);
    await nextStart(2);
    await deliver(flow);
    expect(queue.state()).toEqual({ state: "idle" });
    expect(board().shots.map(({ picture }) => picture !== null)).toEqual([true, true]);
  });

  it("keeps the pictures of what a new version did not change", async () => {
    approveTheScript();
    await approveOutfit();
    await drawThePlace();
    await queue.draw(storyId);
    await nextStart(1);
    await deliver(flow);
    await nextStart(2);
    await deliver(flow);
    approveAll("shots");
    const before = board().shots.map(({ picture }) => picture);

    writeScript("Mina burns it");
    approveTheScript();

    expect(board().places[0]?.approvedAt).toBeInstanceOf(Date);
    expect(board().shots[0]?.picture).toBe(before[0]);
    expect(board().shots[0]?.approvedAt).toBeInstanceOf(Date);
    expect(board().shots[1]).toMatchObject({ approvedAt: null, picture: null });
  });

  it("asks for new shots after the place got a new picture", async () => {
    approveTheScript();
    await approveOutfit();
    await drawThePlace();
    const [place] = board().places;
    expect(place?.picture).toBeTruthy();
    await queue.draw(storyId, { itemId: place?.id });
    await deliver(flow);
    expect(board().places[0]?.approvedAt).toBeNull();
    expect(board().shots[0]?.waitingFor).toBe('Approve the picture of the place "bakery" first');
    expect(() => {
      if (place?.picture) {
        approvePictures(db, storyId, [{ itemId: place.id, picture: place.picture }]);
      }
    }).toThrow("This picture was replaced");
  });

  it("draws only the kind that was asked for", async () => {
    approveTheScript();
    await approveOutfit();
    await drawThePlace();
    expect(await queue.draw(storyId, { kind: "place" })).toMatchObject({ ok: false });
    writeScript();
    approveTheScript();

    expect(await queue.draw(storyId, { kind: "shot" })).toEqual({ ok: true });
    await nextStart(1);
    await deliver(flow);
    await nextStart(2);
    await deliver(flow);
    expect(queue.state()).toEqual({ state: "idle" });
    expect(startsOf(flow)).toHaveLength(2);
  });

  it("approves several pictures at once, or none when one was replaced", async () => {
    approveTheScript();
    await approveOutfit();
    await drawThePlace();
    await queue.draw(storyId, { kind: "shot" });
    await nextStart(1);
    await deliver(flow);
    await nextStart(2);
    await deliver(flow);
    const seen = board().shots.flatMap(({ id, picture }) =>
      picture ? [{ itemId: id, picture }] : [],
    );
    const stale = seen.map((shotSeen, index) =>
      index === 1
        ? { ...shotSeen, picture: board().places[0]?.picture ?? shotSeen.picture }
        : shotSeen,
    );
    expect(() => {
      approvePictures(db, storyId, stale);
    }).toThrow("This picture was replaced");
    expect(board().shots.map(({ approvedAt }) => approvedAt)).toEqual([null, null]);

    approvePictures(db, storyId, seen);
    expect(board().shots.every(({ approvedAt }) => approvedAt !== null)).toBe(true);
  });

  it("does not let a shot run start while places are drawn for the places only", async () => {
    approveTheScript();
    await approveOutfit();
    await queue.draw(storyId, { kind: "place" });
    await deliver(flow);
    expect(queue.state()).toEqual({ state: "idle" });
    expect(startsOf(flow)).toHaveLength(1);
  });

  it("pauses at a failure and starts nothing by itself", async () => {
    approveTheScript();
    await queue.draw(storyId);
    const id = startsOf(flow)[0]?.id ?? "";
    flow.peer.receive({ id, isWarning: false, problem: "No picture came", type: "pictureFailed" });
    expect(queue.state()).toEqual({
      isWarning: false,
      problem: "No picture came",
      state: "paused",
      storyId,
    });
    expect(startsOf(flow)).toHaveLength(1);
    expect(await queue.draw(storyId)).toEqual({ ok: true });
  });

  it("stays paused after a warning, also after a restart, until the user looked", async () => {
    approveTheScript();
    await queue.draw(storyId);
    const id = startsOf(flow)[0]?.id ?? "";
    flow.peer.receive({ id, isWarning: true, problem: "Unusual activity", type: "pictureFailed" });
    queue.close();
    flow = createFakeFlow(folder, savedWarning(db));
    queue = newQueue();
    const sheet = () =>
      startSheet(
        { db, folder, pictures: flow.pictures },
        { characterId: mina.id, kind: "identity" },
      );

    expect(queue.state()).toMatchObject({ isWarning: true, state: "paused" });
    expect(await queue.draw(storyId)).toMatchObject({ ok: false });
    expect(await sheet()).toMatchObject({ ok: false });
    queue.clear();
    expect(await sheet()).toEqual({ ok: true });
  });

  it("does not repeat a picture that was being drawn when the app closed", async () => {
    approveTheScript();
    await queue.draw(storyId);
    queue.close();
    flow = createFakeFlow(folder);
    queue = newQueue();

    expect(queue.state()).toMatchObject({ isWarning: false, state: "paused" });
    expect(startsOf(flow)).toHaveLength(0);
  });

  it("forgets the queue when the user stops, also from the Flow card", async () => {
    approveTheScript();
    await queue.draw(storyId);
    flow.pictures.stop();
    expect(queue.state()).toEqual({ state: "idle" });
    await queue.draw(storyId);
    queue.stop();
    expect(queue.state()).toEqual({ state: "idle" });
    expect(flow.orders.at(-1)?.type).toBe("pictureStop");
  });

  it("pauses without a story when the story is deleted while Flow works", async () => {
    approveTheScript();
    await queue.draw(storyId);
    deleteStory(db, storyId);
    await deliver(flow);
    expect(queue.state()).toMatchObject({
      problem: "This story no longer exists",
      storyId: null,
    });
  });

  describe("a place that changed", () => {
    const writeCrash = (): void => {
      saveScript(db, storyId, {
        hook: "A fire",
        options: ["Stay", "Run"],
        places: [
          { description: "A small bakery with a red door", name: "bakery" },
          { changedFrom: "bakery", description: "The door is burnt black", name: "after fire" },
        ],
        question: "What now?",
        scenes: [
          { place: "bakery", shots: [shot("Mina bakes")], time: "dawn" },
          { place: "after fire", shots: [shot("Mina looks")], time: "noon" },
        ],
      });
    };

    const drawAndApprovePlaces = async (): Promise<void> => {
      await queue.draw(storyId, { kind: "place" });
      await deliver(flow);
      approveAll("places");
    };

    beforeEach(async () => {
      writeCrash();
      approveTheScript();
      await approveOutfit();
    });

    it("waits for the place before and is then drawn from its picture", async () => {
      expect(board().places[1]).toMatchObject({
        source: "bakery",
        waitingFor: 'Approve the picture of the place "bakery" first',
      });
      await drawAndApprovePlaces();
      expect(queue.state()).toEqual({ state: "idle" });
      expect(board().places[1]?.waitingFor).toBeNull();

      await queue.draw(storyId, { kind: "place" });
      const order = await nextStart(2);
      expect(order?.references).toHaveLength(1);
      expect(order?.request.prompt).toContain("the same place as Image 1");
      await deliver(flow);
      approveAll("places");
      expect(board().shots.map(({ source, waitingFor }) => [source, waitingFor])).toEqual([
        ["bakery", null],
        ["after fire", null],
      ]);
    });

    it("has to be drawn again when the place before got a new picture", async () => {
      await drawAndApprovePlaces();
      await drawAndApprovePlaces();
      const [base, changed] = board().places;
      expect(changed?.picture).toBeTruthy();

      await queue.draw(storyId, { itemId: base?.id });
      await deliver(flow);
      approveAll("places");
      expect(board().places[1]).toMatchObject({ picture: null, waitingFor: null });
    });
  });

  it("adds the note of the user to this one drawing only, and keeps the picture", async () => {
    approveTheScript();
    await drawThePlace();
    const [place] = board().places;

    await queue.draw(storyId, { itemId: place?.id, note: "A round\nwindow" });
    expect(startsOf(flow)[0]?.request.prompt).toContain("this picture: A round window");
    await deliver(flow);
    expect(board().places[0]?.picture).toBeTruthy();

    await queue.draw(storyId, { itemId: place?.id });
    expect((await nextStart(2))?.request.prompt).not.toContain("round window");
  });
});
