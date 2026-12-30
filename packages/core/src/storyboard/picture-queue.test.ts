import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { insertCharacter, updateCharacter } from "@packages/db/characters/query";
import type { Character } from "@packages/db/characters/table";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { chooseCast, deleteEpisode, insertEpisode } from "@packages/db/episodes/query";
import { setLibraryProject } from "@packages/db/library/query";
import { listEpisodePlaces, listPlaces, listProjectsOfPlace } from "@packages/db/places/query";
import { insertProject } from "@packages/db/projects/query";
import { findScript, type ScriptContent } from "@packages/db/scripts/query";
import { flowProjectPathSchema } from "@packages/db/stories/google-paths";
import { insertStory } from "@packages/db/stories/query";
import type { StoryId } from "@packages/db/stories/story-id";
import { writeQueue } from "@packages/db/storyboard/query";
import { mustFindCharacter } from "../characters/must-find-character";
import { approveCharacterSheet, startSheet, type SheetId } from "../characters/sheets";
import {
  createFakePictures,
  deliver,
  lastStartOf,
  PATIENCE,
  PICTURE,
  type FakePictures,
} from "../pictures/fake-picture-source";
import { readCast } from "../scripts/cast";
import { keepScript } from "../scripts/keep-script";
import { resolveLooks } from "../scripts/known-looks";
import { readKnownPlaces, resolvePlaces } from "../scripts/known-places";
import { approveEpisodeScript } from "../scripts/write-script";
import { createPictureQueue, savedWarning, type PictureQueue } from "./picture-queue";
import {
  approvePictures,
  choosePicture,
  listDrawable,
  readStoryboard,
  takeNewPlace,
  takeNewSheet,
  type StoryboardItemId,
} from "./storyboard";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");

let db: Database;
let episodeId: EpisodeId;
let flow: FakePictures;
let folder: string;
let mina: Character;
let queue: PictureQueue;
let storyId: StoryId;

const newQueue = (): PictureQueue =>
  createPictureQueue({ db, folder, onChange: () => undefined, pictures: flow.pictures });

const shot = (picture: string, lookName: string | null = null) => ({
  characters: [{ id: mina.id, look: lookName }],
  lines: [{ speaker: null, style: "calm", text: "..." }],
  motion: "static" as const,
  picture,
});

const save = (script: ScriptContent): void => {
  const resolved = resolveLooks(
    readCast(db, episodeId),
    resolvePlaces(readKnownPlaces(db, episodeId), script),
  );
  keepScript(db, episodeId, { idea: "A letter", language: "en" }, resolved);
};

/** One place with two shots of Mina. */
const writeScript = (second = "Mina reads it"): void => {
  save({
    hook: "A letter",
    looks: [],
    options: ["Open it", "Burn it"],
    places: [{ description: "A small bakery with a red door", name: "bakery" }],
    question: "What now?",
    scenes: [{ place: "bakery", shots: [shot("Mina finds a letter"), shot(second)], time: "dawn" }],
  });
};

const approveTheScript = (): void => {
  const id = findScript(db, episodeId)?.id;
  if (!id) {
    throw new Error("There is no script");
  }
  approveEpisodeScript(db, episodeId, id);
};

const board = () => readStoryboard(db, episodeId);

const approveAll = (kind: "places" | "shots"): void => {
  for (const { id, isOutdated, picture } of board()[kind]) {
    if (picture && !isOutdated) {
      approvePictures(db, episodeId, [{ itemId: id, picture }]);
    }
  }
};

const nextStart = async (count: number) => {
  await vi.waitFor(() => {
    expect(flow.starts).toHaveLength(count);
  }, PATIENCE);
  return flow.starts.at(-1);
};

const identity = () => mustFindCharacter(db, mina.id);
const identitySheet = (): SheetId => ({ characterId: mina.id, kind: "identity" });

/** Draws the character's own sheet and approves it. */
const approveSheet = async (): Promise<void> => {
  await startSheet({ clothes: NO_CLOTHES, db, folder, pictures: flow.pictures }, identitySheet());
  await deliver(flow);
  const { picture } = identity();
  if (picture) {
    approveCharacterSheet(db, identitySheet(), picture);
  }
  flow.starts.length = 0;
};

/** The place is drawn and approved, so the shots can be drawn. */
const drawThePlace = async (): Promise<void> => {
  expect(await queue.draw(episodeId)).toEqual({ ok: true });
  await deliver(flow);
  approveAll("places");
  flow.starts.length = 0;
};

/** The adults here have no kind, so only a child reads an outfit picture. */
const CHILD_CLOTHES = path.join(tmpdir(), "storypilot-child-clothes.jpg");
const NO_CLOTHES = {
  anime: { boy: CHILD_CLOTHES, girl: CHILD_CLOTHES },
  real: { boy: CHILD_CLOTHES, girl: CHILD_CLOTHES },
  webtoon: { boy: CHILD_CLOTHES, girl: CHILD_CLOTHES },
};

beforeEach(async () => {
  await writeFile(CHILD_CLOTHES, new Uint8Array(9));
  folder = await mkdtemp(path.join(tmpdir(), "storypilot-queue-"));
  db = openDatabase(":memory:", MIGRATIONS);
  storyId = insertStory(db, insertProject(db, "Shop").id, "Letter").id;
  episodeId = insertEpisode(db, storyId).id;
  mina = insertCharacter(db, { description: "A tall woman, 40", name: "Mina" });
  chooseCast(db, episodeId, [mina.id]);
  flow = createFakePictures(folder);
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
    expect(await queue.draw(episodeId)).toMatchObject({ ok: false });
    expect(board().places[0]?.waitingFor).toBe("Approve the script first");
    expect(queue.state()).toEqual({ state: "idle" });
  });

  it("draws the shots from the approved character sheets and place, one after another", async () => {
    approveTheScript();
    await approveSheet();
    expect(board().shots[0]?.waitingFor).toBe('Approve the picture of the place "bakery" first');
    await drawThePlace();
    expect(queue.state()).toEqual({ state: "idle" });

    expect(await queue.draw(episodeId)).toEqual({ ok: true });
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
    await approveSheet();
    await drawThePlace();
    await queue.draw(episodeId);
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

  it("draws a place once for all episodes, in the Flow project of the library", async () => {
    const library = flowProjectPathSchema.parse("/project/library-1");
    setLibraryProject(db, library);
    approveTheScript();
    await approveSheet();
    await queue.draw(episodeId);
    expect(flow.starts).toMatchObject([{ target: { saved: library } }]);
    await deliver(flow);
    approveAll("places");
    const [place] = board().places;
    await queue.draw(episodeId, { kind: "shot" });
    expect(flow.starts.at(-1)).toMatchObject({ target: { saved: null } });
    queue.stop();

    episodeId = insertEpisode(db, storyId).id;
    writeScript();
    approveTheScript();
    expect(listPlaces(db)).toHaveLength(1);
    expect(board().places[0]).toMatchObject({ isReady: true, picture: place?.picture });
    expect(board().shots[0]).toMatchObject({ waitingFor: null });
    expect(await queue.draw(episodeId, { kind: "place" })).toMatchObject({ ok: false });
  });

  describe("a new sheet of a character", () => {
    const drawTheShots = async (): Promise<void> => {
      await queue.draw(episodeId);
      await nextStart(1);
      await deliver(flow);
      await nextStart(2);
      await deliver(flow);
      approveAll("shots");
      flow.starts.length = 0;
    };
    const shotPictures = (id = episodeId) =>
      readStoryboard(db, id).shots.map(({ picture }) => picture);

    beforeEach(async () => {
      await approveSheet();
      approveTheScript();
      await drawThePlace();
      await drawTheShots();
    });

    it("leaves the shots of an episode alone until the user takes it over", async () => {
      const before = board().shots;
      const old = identity().picture;
      await approveSheet();
      const newPicture = identity().picture;
      expect(newPicture).not.toBe(old);
      expect(board().shots).toEqual(before);
      expect(board().people).toMatchObject([{ isReady: true, newPicture, picture: old }]);

      if (newPicture) {
        takeNewSheet(db, episodeId, { characterId: mina.id, lookId: null, picture: newPicture });
      }
      expect(board().people).toMatchObject([{ newPicture: null, picture: newPicture }]);
      expect(board().shots).toMatchObject([
        { picture: null, waitingFor: null },
        { picture: null, waitingFor: null },
      ]);
      expect(board().places[0]?.approvedAt).toBeInstanceOf(Date);
    });

    it("is not offered before the user approved it, and shots can still be drawn", async () => {
      await startSheet(
        { clothes: NO_CLOTHES, db, folder, pictures: flow.pictures },
        identitySheet(),
      );
      await deliver(flow);
      const { picture } = identity();
      expect(board().people).toMatchObject([{ isReady: true, newPicture: null }]);
      expect(() => {
        if (picture) {
          takeNewSheet(db, episodeId, { characterId: mina.id, lookId: null, picture });
        }
      }).toThrow("This picture was replaced");

      writeScript("Mina burns it");
      approveTheScript();
      flow.starts.length = 0;
      expect(await queue.draw(episodeId, { kind: "shot" })).toEqual({ ok: true });
      await deliver(flow);
      expect(shotPictures().every((shotPicture) => shotPicture !== null)).toBe(true);
    });

    it("is used by an episode that has no shots yet", async () => {
      const firstId = episodeId;
      const before = shotPictures();
      await approveSheet();
      episodeId = insertEpisode(db, storyId).id;
      expect(board().people).toMatchObject([{ newPicture: null, picture: identity().picture }]);
      writeScript();
      approveTheScript();
      await drawTheShots();
      expect(shotPictures().every((picture) => picture !== null)).toBe(true);
      expect(shotPictures(firstId)).toEqual(before);
    });
  });

  it("keeps the shots after the place got a new picture, until the user takes it over", async () => {
    approveTheScript();
    await approveSheet();
    await drawThePlace();
    await queue.draw(episodeId, { kind: "shot" });
    await nextStart(1);
    await deliver(flow);
    await nextStart(2);
    await deliver(flow);
    approveAll("shots");
    const { places, shots } = board();
    const [old] = places;
    if (!old?.picture) {
      throw new Error("The place was not drawn");
    }

    await queue.draw(episodeId, { itemId: old.id });
    await deliver(flow);
    expect(board().shots).toEqual(shots);
    expect(board().places[0]).toMatchObject({ approvedAt: null, isReady: true, newPicture: null });
    const seenOld = { itemId: old.id, picture: old.picture };
    expect(() => {
      approvePictures(db, episodeId, [seenOld]);
    }).toThrow("This picture was replaced");

    approveAll("places");
    const newPicture = board().places[0]?.newPicture;
    expect(newPicture).toBeTruthy();
    expect(newPicture).toBe(board().places[0]?.picture);
    expect(board().shots).toEqual(shots);
    expect(() => {
      takeNewPlace(db, episodeId, seenOld);
    }).toThrow("This picture was replaced");
    if (newPicture) {
      takeNewPlace(db, episodeId, { itemId: old.id, picture: newPicture });
    }
    expect(board().places[0]?.newPicture).toBeNull();
    expect(board().shots).toMatchObject([
      { picture: null, waitingFor: null },
      { picture: null, waitingFor: null },
    ]);
  });

  it("draws a shot from the sheet of the look that the script names", async () => {
    await approveSheet();
    const script = {
      hook: "A fall",
      looks: [{ characterId: mina.id, name: "Hurt", outfit: "A green coat, one arm in a cast" }],
      options: ["Stay", "Run"],
      places: [{ description: "A small bakery", name: "bakery" }],
      question: "What now?",
      scenes: [
        { place: "bakery", shots: [shot("Mina falls"), shot("Mina sits", "Hurt")], time: "dawn" },
      ],
    };
    save(script);
    expect(board().people).toMatchObject([{ isReady: true, title: "Mina" }]);
    expect(board().shots[1]).toMatchObject({ waitingFor: "Approve the script first" });

    approveTheScript();
    await drawThePlace();
    const [first, hurt] = board().people;
    expect(hurt).toMatchObject({ isReady: false, title: "Mina (Hurt)" });
    expect(board().shots).toMatchObject([
      { waitingFor: null },
      { waitingFor: "Approve the outfit sheet of Mina (Hurt) first" },
    ]);

    if (!hurt?.lookId) {
      throw new Error("The look is not in the library");
    }
    const sheet: SheetId = { kind: "outfit", lookId: hurt.lookId };
    await startSheet({ clothes: NO_CLOTHES, db, folder, pictures: flow.pictures }, sheet);
    await deliver(flow);
    const picture = board().people[1]?.picture;
    if (picture) {
      approveCharacterSheet(db, sheet, picture);
    }
    const [bakery] = board().places;
    expect(
      listDrawable(db, episodeId)
        .filter(({ kind }) => kind === "shot")
        .map(({ drawing }) => drawing?.references),
    ).toEqual([
      [first?.picture, bakery?.picture],
      [picture, bakery?.picture],
    ]);
  });

  it("draws only the kind that was asked for", async () => {
    approveTheScript();
    await approveSheet();
    await drawThePlace();
    expect(await queue.draw(episodeId, { kind: "place" })).toMatchObject({ ok: false });
    writeScript();
    approveTheScript();

    expect(await queue.draw(episodeId, { kind: "shot" })).toEqual({ ok: true });
    await nextStart(1);
    await deliver(flow);
    await nextStart(2);
    await deliver(flow);
    expect(queue.state()).toEqual({ state: "idle" });
    expect(flow.starts).toHaveLength(2);
  });

  it("approves several pictures at once, or none when one was replaced", async () => {
    approveTheScript();
    await approveSheet();
    await drawThePlace();
    await queue.draw(episodeId, { kind: "shot" });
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
      approvePictures(db, episodeId, stale);
    }).toThrow("This picture was replaced");
    expect(board().shots.map(({ approvedAt }) => approvedAt)).toEqual([null, null]);

    approvePictures(db, episodeId, seen);
    expect(board().shots.every(({ approvedAt }) => approvedAt !== null)).toBe(true);
  });

  it("does not let a shot run start while places are drawn for the places only", async () => {
    approveTheScript();
    await approveSheet();
    await queue.draw(episodeId, { kind: "place" });
    await deliver(flow);
    expect(queue.state()).toEqual({ state: "idle" });
    expect(flow.starts).toHaveLength(1);
  });

  it("takes the user's own picture of a place or shot, without asking Flow", async () => {
    writeScript();
    approveTheScript();
    await approveSheet();
    const choose = (itemId: StoryboardItemId) =>
      choosePicture({ db, folder }, episodeId, itemId, PICTURE);
    const [place] = board().places;
    const [first] = board().shots;
    if (!place || !first) {
      throw new Error("There is no place or shot");
    }
    await expect(choose(first.id)).rejects.toThrow("Approve the picture of the place");
    await choose(place.id);
    approveAll("places");
    await choose(first.id);
    expect(board().shots[0]).toMatchObject({ approvedAt: null, isOutdated: false });
    expect(board().shots[0]?.picture).toBeTruthy();
    expect(flow.starts).toEqual([]);
  });

  it("pauses at a failure and starts nothing by itself", async () => {
    approveTheScript();
    await queue.draw(episodeId);
    lastStartOf(flow).hooks.onFailed("No picture came");
    expect(queue.state()).toEqual({
      isWarning: false,
      problem: "No picture came",
      state: "paused",
      episodeId,
    });
    expect(flow.starts).toHaveLength(1);
    expect(await queue.draw(episodeId)).toEqual({ ok: true });
  });

  it("stays paused after a warning, also after a restart, until Flow no longer holds it", async () => {
    approveTheScript();
    await queue.draw(episodeId);
    lastStartOf(flow).hooks.onFailed("Unusual activity", true);
    queue.close();
    flow = createFakePictures(folder, savedWarning(db));
    queue = newQueue();
    const sheet = () =>
      startSheet(
        { clothes: NO_CLOTHES, db, folder, pictures: flow.pictures },
        { characterId: mina.id, kind: "identity" },
      );

    expect(queue.state()).toMatchObject({ isWarning: true, state: "paused" });
    expect(await queue.draw(episodeId)).toMatchObject({ ok: false });
    expect(await sheet()).toMatchObject({ ok: false });
    queue.clear();
    expect(await sheet()).toMatchObject({ ok: false });
    queue.warningGone();
    flow.pictures.warningGone();
    expect(await sheet()).toEqual({ ok: true });
  });

  it("draws with another service while Flow is warned, and keeps the saved warning", async () => {
    approveTheScript();
    await queue.draw(episodeId);
    lastStartOf(flow).hooks.onFailed("Unusual activity", true);

    flow.source.usesTabgate = false;
    expect(await queue.draw(episodeId)).toEqual({ ok: true });
    await deliver(flow);
    queue.stop();
    expect(savedWarning(db)).toBe("Unusual activity");

    queue.close();
    flow = createFakePictures(folder, savedWarning(db));
    queue = newQueue();
    expect(await queue.draw(episodeId)).toMatchObject({ ok: false });
    expect(queue.state()).toMatchObject({ isWarning: true, state: "paused" });
    expect(flow.starts).toHaveLength(0);

    queue.warningGone();
    flow.pictures.warningGone();
    expect(savedWarning(db)).toBeUndefined();
    const [place] = board().places;
    expect(await queue.draw(episodeId, { itemId: place?.id })).toEqual({ ok: true });
  });

  it("keeps a warning that an earlier version saved, when another service draws", async () => {
    approveTheScript();
    writeQueue(db, { episodeId, isWarning: true, problem: "Unusual activity" });
    flow = createFakePictures(folder, savedWarning(db));
    queue = newQueue();

    flow.source.usesTabgate = false;
    expect(await queue.draw(episodeId)).toEqual({ ok: true });
    queue.stop();
    expect(savedWarning(db)).toBe("Unusual activity");
  });

  it("pauses with the warning when the user changes to Flow while it draws", async () => {
    save({
      hook: "A fire",
      looks: [],
      options: ["Stay", "Run"],
      places: [
        { description: "A small bakery with a red door", name: "bakery" },
        { description: "A quiet street", name: "street" },
      ],
      question: "What now?",
      scenes: [
        { place: "bakery", shots: [shot("Mina bakes")], time: "dawn" },
        { place: "street", shots: [shot("Mina walks")], time: "noon" },
      ],
    });
    approveTheScript();
    await queue.draw(episodeId);
    lastStartOf(flow).hooks.onFailed("Unusual activity", true);
    flow.source.usesTabgate = false;
    await queue.draw(episodeId);

    flow.source.usesTabgate = true;
    await deliver(flow);
    await vi.waitFor(() => {
      expect(queue.state()).toMatchObject({ isWarning: true, problem: "Unusual activity" });
    }, PATIENCE);
    expect(flow.starts).toHaveLength(2);
  });

  it("does not repeat a picture that was being drawn when the app closed", async () => {
    approveTheScript();
    await queue.draw(episodeId);
    queue.close();
    flow = createFakePictures(folder);
    queue = newQueue();

    expect(queue.state()).toMatchObject({ isWarning: false, state: "paused" });
    expect(flow.starts).toHaveLength(0);
  });

  it("forgets the queue when the user stops, also from the Flow card", async () => {
    approveTheScript();
    await queue.draw(episodeId);
    flow.pictures.stop();
    expect(queue.state()).toEqual({ state: "idle" });
    await queue.draw(episodeId);
    queue.stop();
    expect(queue.state()).toEqual({ state: "idle" });
    expect(lastStartOf(flow).isStopped).toBe(true);
  });

  it("pauses without an episode when the episode is deleted while Flow works", async () => {
    approveTheScript();
    await queue.draw(episodeId);
    deleteEpisode(db, episodeId);
    await deliver(flow);
    expect(queue.state()).toMatchObject({
      problem: "This episode no longer exists",
      episodeId: null,
    });
  });

  describe("a place that changed", () => {
    const writeCrash = (): void => {
      save({
        hook: "A fire",
        looks: [],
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
      await queue.draw(episodeId, { kind: "place" });
      await deliver(flow);
      approveAll("places");
    };

    beforeEach(async () => {
      writeCrash();
      approveTheScript();
      await approveSheet();
    });

    it("waits for the place before and is then drawn from its picture", async () => {
      expect(board().places[1]).toMatchObject({
        source: "bakery",
        waitingFor: 'Approve the picture of the place "bakery" first',
      });
      await drawAndApprovePlaces();
      expect(queue.state()).toEqual({ state: "idle" });
      expect(board().places[1]?.waitingFor).toBeNull();

      await queue.draw(episodeId, { kind: "place" });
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

      await queue.draw(episodeId, { itemId: base?.id });
      await deliver(flow);
      expect(board().places[1]).toMatchObject({ approvedAt: null, isOutdated: true });
      approveAll("places");
      expect(board().places[1]).toMatchObject({
        approvedAt: null,
        picture: changed?.picture,
        waitingFor: null,
      });
      expect(() => {
        if (changed?.picture) {
          approvePictures(db, episodeId, [{ itemId: changed.id, picture: changed.picture }]);
        }
      }).toThrow('This was drawn from an older picture of "bakery"');

      flow.starts.length = 0;
      expect(await queue.draw(episodeId, { kind: "place" })).toEqual({ ok: true });
      await nextStart(1);
      await deliver(flow);
      approveAll("places");
      expect(board().places[1]).toMatchObject({ isOutdated: false, isReady: true });
    });

    it("stays with the episodes of its story, and the next one can use it alone", async () => {
      expect(listEpisodePlaces(db, episodeId).map(({ name }) => name)).toEqual([
        "bakery",
        "after fire",
      ]);
      expect(listPlaces(db).map(({ id }) => listProjectsOfPlace(db, id).length)).toEqual([1, 0]);
      await drawAndApprovePlaces();
      await drawAndApprovePlaces();

      episodeId = insertEpisode(db, storyId).id;
      save({
        hook: "Later",
        looks: [],
        options: ["Stay", "Run"],
        places: [],
        question: "What now?",
        scenes: [{ place: "p2", shots: [shot("Mina cleans")], time: "noon" }],
      });
      approveTheScript();
      expect(board().places).toMatchObject([
        { isReady: true, source: "bakery", title: "after fire" },
      ]);
      expect(board().shots).toMatchObject([{ source: "after fire", waitingFor: null }]);
    });
  });

  it("adds the note of the user to this one drawing only, and keeps the picture", async () => {
    approveTheScript();
    await drawThePlace();
    const [place] = board().places;

    await queue.draw(episodeId, { itemId: place?.id, note: "A round\nwindow" });
    expect(flow.starts[0]?.request.prompt).toContain("this picture: A round window");
    await deliver(flow);
    expect(board().places[0]?.picture).toBeTruthy();

    await queue.draw(episodeId, { itemId: place?.id });
    expect((await nextStart(2))?.request.prompt).not.toContain("round window");
  });
});

describe("shots with a child", () => {
  beforeEach(() => {
    updateCharacter(db, mina.id, { description: "8 years old", kind: "girl", name: "Mina" });
  });

  it("are not drawn from words that do not fit a child", async () => {
    writeScript("Mina in a bikini");
    approveTheScript();
    await approveSheet();
    await drawThePlace();

    expect(board().shots.map(({ waitingFor }) => waitingFor)).toEqual([
      null,
      'Words about a child cannot say "bikini". Change them',
    ]);
  });

  it("refuse such words in what the user wants different", async () => {
    approveTheScript();
    await approveSheet();
    await drawThePlace();
    const itemId = board().shots[0]?.id;
    if (!itemId) {
      throw new Error("There is no shot");
    }

    expect(await queue.draw(episodeId, { itemId, note: "a swimsuit" })).toMatchObject({
      ok: false,
      problem: 'Words about a child cannot say "swimsuit". Change them',
    });
    expect(flow.starts).toEqual([]);
  });
});
