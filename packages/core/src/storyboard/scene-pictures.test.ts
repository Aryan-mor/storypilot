import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { approveIdentity, insertCharacter, saveIdentity } from "@packages/db/characters/query";
import type { Character } from "@packages/db/characters/table";
import { closeDatabase } from "@packages/db/database";
import { chooseCast } from "@packages/db/episodes/query";
import { pictureNameSchema, type PictureName } from "@packages/db/pictures/picture-name";
import type { ScenePosition } from "@packages/db/scripts/position-query";
import { findScript, type ScriptContent, type ShotContent } from "@packages/db/scripts/query";
import { kindSchema } from "@packages/db/worlds/world-id";
import { mustFindCharacter } from "../characters/must-find-character";
import { runCommand } from "../commands";
import { changeCast } from "../episodes/choose-cast";
import { createFakePictures, deliver, PATIENCE, PICTURE } from "../pictures/fake-picture-source";
import { readCast } from "../scripts/cast";
import { keepScript } from "../scripts/keep-script";
import { readKnownPlaces, resolvePlaces } from "../scripts/known-places";
import { readScriptAnswer } from "../scripts/read-answer";
import { changePrompt, type StoryBrief } from "../scripts/script-prompt";
import { createTestEpisode, testShot, type TestEpisode } from "../takes/test-episode";
import { collectReel } from "../video/collect-reel";
import { WORLDS } from "../worlds/worlds";
import { createPictureQueue } from "./picture-queue";
import {
  approvePictures,
  choosePicture,
  keepDrawing,
  listDrawable,
  readStoryboard,
  type DrawableItem,
  type StoryboardItemKind,
} from "./storyboard";

const MAIN_FIRST = "Approve the main picture of scene 1 first";

let env: TestEpisode;
let ada: Character;
let folder: string;
let size: number;

beforeEach(() => {
  env = createTestEpisode();
  ada = insertCharacter(env.db, { description: "A woman; red hair", name: "Ada" });
  chooseCast(env.db, env.episode.id, [env.ida.id, env.tom.id, ada.id]);
  folder = mkdtempSync(path.join(tmpdir(), "storypilot-scene-"));
  size = 10;
});

afterEach(() => {
  closeDatabase(env.db);
  rmSync(folder, { force: true, recursive: true });
});

const run = (name: string, input: object) => runCommand({ db: env.db }, name, input);

const at = (
  { id }: Character,
  side: ScenePosition["side"],
  spot = `seated on the ${side}`,
): ScenePosition => ({ characterId: id, side, spot });

const everybody = (): ScenePosition[] => [
  at(env.ida, "left"),
  at(env.tom, "center"),
  at(ada, "right"),
];

type Scene = ScriptContent["scenes"][number];

const scene = (shots: readonly ShotContent[], positions?: readonly ScenePosition[]): Scene => ({
  place: "bakery",
  positions,
  shots,
  time: "dawn",
});

const save = (scenes: readonly Scene[], looks: ScriptContent["looks"] = []): void => {
  const script: ScriptContent = {
    ending: "end_of_story",
    hook: "Now",
    looks,
    options: [],
    places: [{ description: "Small", name: "bakery" }],
    question: "",
    scenes,
  };
  const known = readKnownPlaces(env.db, env.episode.id);
  const wish = { idea: "A letter", language: "en" } as const;
  keepScript(env.db, env.episode.id, wish, resolvePlaces(known, script));
};

const savedScript = () => {
  const script = findScript(env.db, env.episode.id);
  if (!script) {
    throw new Error("There is no script");
  }
  return script;
};

const savedScene = (index = 0) => {
  const found = savedScript().scenes[index];
  if (!found) {
    throw new Error("There is no scene");
  }
  return found;
};

const tomShot = (): ShotContent => testShot("Close-up of Tom", [env.tom], env.tom);

/** A new file of its own size, which tells the references apart. */
const newPicture = (): PictureName => {
  size += 1;
  const name = pictureNameSchema.parse(`${randomUUID()}.png`);
  writeFileSync(path.join(folder, name), new Uint8Array(size));
  return name;
};

const approveSheets = (): void => {
  for (const { id } of [env.ida, env.tom, ada]) {
    const sheet = newPicture();
    saveIdentity(env.db, id, sheet);
    approveIdentity(env.db, id, sheet);
  }
};

const sheetOf = ({ id }: Character): PictureName => {
  const picture = mustFindCharacter(env.db, id).picture;
  if (!picture) {
    throw new Error("There is no sheet");
  }
  return picture;
};

const itemsOf = (kind: StoryboardItemKind): DrawableItem[] =>
  listDrawable(env.db, env.episode.id).filter((item) => item.kind === kind);

const itemAt = (kind: StoryboardItemKind, index = 0): DrawableItem => {
  const item = itemsOf(kind)[index];
  if (!item) {
    throw new Error(`There is no ${kind}`);
  }
  return item;
};

const draw = (kind: StoryboardItemKind): void => {
  for (const { drawing, id } of itemsOf(kind)) {
    if (drawing) {
      const picture = newPicture();
      keepDrawing(env.db, env.episode.id, drawing, picture);
      approvePictures(env.db, env.episode.id, [{ itemId: id, picture }]);
    }
  }
};

const prepare = (...scenes: readonly Scene[]): void => {
  save(scenes);
  env.approveScript();
  approveSheets();
  draw("place");
};

describe("scripts.setScenePositions", () => {
  it("saves, replaces and removes them, and keeps the approval and the ids", () => {
    prepare(scene([tomShot()]));
    const before = savedScript();
    const sceneId = savedScene().id;

    const positions = everybody();
    expect(run("scripts.setScenePositions", { positions, sceneId })).toEqual({
      ok: true,
      value: { positions, sceneId },
    });
    expect(savedScene().positions).toEqual(positions);
    expect(savedScript().approvedAt).toEqual(before.approvedAt);
    expect(savedScene().id).toBe(sceneId);
    expect(savedScene().shots.map(({ id }) => id)).toEqual(
      before.scenes[0]?.shots.map(({ id }) => id),
    );

    const fewer = [at(ada, "left"), at(env.tom, "right")];
    expect(run("scripts.setScenePositions", { positions: fewer, sceneId }).ok).toBe(true);
    expect(savedScene().positions).toEqual(fewer);
    expect(run("scripts.setScenePositions", { positions: [], sceneId }).ok).toBe(true);
    expect(savedScene().positions).toEqual([]);
  });

  it("refuses a character of another episode, one listed twice and a scene that is gone", () => {
    save([scene([tomShot()])]);
    const sceneId = savedScene().id;
    const stranger = insertCharacter(env.db, { description: "A man", name: "Max" });
    const set = (positions: ScenePosition[], id: string = sceneId) =>
      run("scripts.setScenePositions", { positions, sceneId: id });

    expect(set([at(env.ida, "left"), at(stranger, "right")])).toMatchObject({
      ok: false,
      problem: "A position names a character that is not in this episode",
    });
    expect(set([at(env.ida, "left"), at(env.ida, "right")]).ok).toBe(false);
    expect(set(everybody(), randomUUID()).ok).toBe(false);
    expect(savedScene().positions).toEqual([]);
  });

  it("keeps a positioned person in the cast", () => {
    save([scene([tomShot()], everybody())]);
    expect(() => {
      changeCast(env.db, env.episode, [env.ida.id, env.tom.id]);
    }).toThrow("Ada is in the script of this episode");
  });

  it("survives a changed shot, a split shot and the script given back", () => {
    save([scene([testShot("Wide", [env.ida, env.tom], env.ida, env.tom)], everybody())]);
    const shotId = () => savedScene().shots[0]?.id;

    expect(
      run("scripts.saveShot", {
        episodeId: env.episode.id,
        motion: "push_in",
        shotId: shotId(),
      }).ok,
    ).toBe(true);
    expect(savedScene().positions).toEqual(everybody());

    expect(
      run("scripts.splitShotBySpeaker", { episodeId: env.episode.id, shotId: shotId() }).ok,
    ).toBe(true);
    expect(savedScene().shots).toHaveLength(2);
    expect(savedScene().positions).toEqual(everybody());

    expect(
      run("scripts.save", { episodeId: env.episode.id, idea: "A letter", script: savedScript() })
        .ok,
    ).toBe(true);
    expect(savedScene().positions).toEqual(everybody());
  });
});

describe("main pictures", () => {
  it("exist only for a scene with two or more positions", () => {
    save([scene([tomShot()], [at(env.tom, "left")]), scene([tomShot()], everybody())]);

    const { scenes } = readStoryboard(env.db, env.episode.id);
    expect(scenes).toHaveLength(1);
    expect(scenes[0]).toMatchObject({
      description:
        "Ida (left): seated on the left; Tom (center): seated on the center; Ada (right): seated on the right",
      id: savedScene(1).id,
      kind: "scene",
      source: "bakery",
      title: "Scene 2",
    });
    expect(listDrawable(env.db, env.episode.id).map(({ kind }) => kind)).toEqual([
      "place",
      "scene",
      "shot",
      "shot",
    ]);
  });

  it("are drawn from the sheets in the order of the positions, then the place", () => {
    const positions = [at(ada, "left"), at(env.ida, "center"), at(env.tom, "right")];
    prepare(scene([tomShot()], positions));
    const main = itemAt("scene");
    const place = itemAt("place").picture;

    expect(main.waitingFor).toBeNull();
    expect(main.drawing?.references).toEqual([
      sheetOf(ada),
      sheetOf(env.ida),
      sheetOf(env.tom),
      place,
    ]);
    expect(main.drawing?.prompt).toContain("Exactly 3 people, no others.");
  });

  it("hold back a locked shot until approved, which then sends them instead of the place", () => {
    prepare(scene([tomShot()], everybody()));
    const place = itemAt("place").picture;

    expect(itemAt("shot")).toMatchObject({ drawWaitingFor: MAIN_FIRST, waitingFor: null });

    draw("scene");
    const shot = itemAt("shot");
    expect(shot.drawWaitingFor).toBeNull();
    expect(shot.drawing).toMatchObject({ sheets: [{ picture: sheetOf(env.tom) }] });
    expect(shot.drawing?.references).toEqual([
      sheetOf(env.tom),
      sheetOf(env.ida),
      sheetOf(ada),
      itemAt("scene").picture,
    ]);
    expect(shot.drawing?.references).not.toContain(place);
    expect(shot.drawing?.prompt).toContain("Ida (to the left), Ada (to the right)");
  });

  it("do not lock a flashback cut-in or a shot without characters", () => {
    const flashback = { ...tomShot(), isFlashback: true };
    prepare(scene([flashback, testShot("The empty counter", [])], everybody()));

    for (const shot of itemsOf("shot")) {
      expect(shot.drawWaitingFor).toBeNull();
      expect(shot.drawing?.references.at(-1)).toBe(itemAt("place").picture);
      expect(shot.drawing?.prompt).not.toContain("Positions in this scene");
    }
  });

  it("keep their picture when a new version of the script gives the scene a new id", () => {
    prepare(scene([tomShot()], everybody()));
    draw("scene");
    const { id, picture } = itemAt("scene");

    save([scene([tomShot()], everybody())]);

    expect(itemAt("scene").id).not.toBe(id);
    expect(itemAt("scene")).toMatchObject({ isReady: true, picture });
  });

  it("use the own clothes of somebody who wears a look only in another scene", () => {
    const aproned = { ...tomShot(), characters: [{ id: env.tom.id, look: "apron" }] };
    save(
      [scene([aproned]), scene([testShot("Ida waits", [env.ida], env.ida)], everybody())],
      [{ characterId: env.tom.id, name: "apron", outfit: "A white apron" }],
    );
    env.approveScript();

    expect(itemAt("scene").waitingFor).toBe("Approve the identity sheet of Ida first");
    expect(readStoryboard(env.db, env.episode.id).people.map(({ title }) => title)).toContain(
      "Tom",
    );
  });

  it("ignore what somebody wears in a flashback cut-in", () => {
    const cutIn = {
      ...tomShot(),
      characters: [{ id: env.tom.id, look: "apron" }],
      isFlashback: true,
    };
    save(
      [scene([cutIn, tomShot()], everybody())],
      [{ characterId: env.tom.id, name: "apron", outfit: "A white apron" }],
    );
    env.approveScript();
    approveSheets();
    draw("place");

    expect(itemAt("scene").waitingFor).toBeNull();
    expect(itemAt("scene").drawing?.references).toEqual([
      sheetOf(env.ida),
      sheetOf(env.tom),
      sheetOf(ada),
      itemAt("place").picture,
    ]);
  });
});

describe("a shot that had its picture before the positions", () => {
  const prepareOldShot = () => {
    prepare(scene([tomShot()]));
    draw("shot");
    const { id, picture } = itemAt("shot");
    const set = run("scripts.setScenePositions", {
      positions: everybody(),
      sceneId: savedScene().id,
    });
    expect(set.ok).toBe(true);
    return { id, picture };
  };

  it("stays approved and goes into the video, and only drawing it waits", () => {
    const { id, picture } = prepareOldShot();

    expect(itemAt("shot")).toMatchObject({
      drawWaitingFor: MAIN_FIRST,
      id,
      isReady: true,
      picture,
      waitingFor: null,
    });
    expect(itemAt("shot").approvedAt).not.toBeNull();
    expect(collectReel(env.db, env.episode.id, folder).missing.join()).not.toContain("picture");
  });

  it("stays so while the main picture is drawn again and not approved yet", () => {
    const { picture } = prepareOldShot();
    draw("scene");
    expect(itemAt("shot").drawWaitingFor).toBeNull();

    const { drawing } = itemAt("scene");
    if (!drawing) {
      throw new Error("There is nothing to draw");
    }
    keepDrawing(env.db, env.episode.id, drawing, newPicture());

    expect(itemAt("shot")).toMatchObject({ drawWaitingFor: MAIN_FIRST, isReady: true, picture });
    expect(collectReel(env.db, env.episode.id, folder).missing.join()).not.toContain("picture");
  });

  it("can still be replaced by the user's own picture and approved", async () => {
    const { id } = prepareOldShot();

    await choosePicture({ db: env.db, folder }, env.episode.id, id, PICTURE);
    const { picture } = itemAt("shot");
    if (!picture) {
      throw new Error("There is no picture");
    }
    approvePictures(env.db, env.episode.id, [{ itemId: id, picture }]);

    expect(itemAt("shot")).toMatchObject({ isReady: true, picture });
  });
});

describe("child words in a position", () => {
  it("block the main picture and drawing its shots, not the shot picture that is there", () => {
    const kim = insertCharacter(env.db, {
      description: "A child; short hair",
      kind: kindSchema.parse("girl"),
      name: "Kim",
    });
    chooseCast(env.db, env.episode.id, [env.ida.id, kim.id]);
    const sheet = newPicture();
    saveIdentity(env.db, kim.id, sheet);
    approveIdentity(env.db, kim.id, sheet);
    prepare(scene([testShot("Ida waits", [env.ida], env.ida)]));
    draw("shot");
    const positions = [at(env.ida, "left"), at(kim, "right", "standing barefoot")];
    const set = run("scripts.setScenePositions", { positions, sceneId: savedScene().id });

    expect(set.ok).toBe(true);
    expect(itemAt("scene").waitingFor).toContain('cannot say "barefoot"');
    expect(itemAt("shot")).toMatchObject({
      drawWaitingFor: MAIN_FIRST,
      isReady: true,
      waitingFor: null,
    });
    expect(itemAt("shot").drawing).toMatchObject({ hasChild: true });
  });
});

describe("the writer", () => {
  it("names the people of the positions by key, and gets them back", () => {
    const cast = readCast(env.db, env.episode.id);
    const positions = [
      { characterId: env.key(env.ida), side: "left", spot: "seated" },
      { characterId: env.key(env.tom), side: "right", spot: "standing" },
    ];
    const answer = {
      hook: "Now",
      places: [{ description: "Small", name: "bakery" }],
      scenes: [
        { place: "bakery", positions, shots: [{ ...tomShot(), characters: [] }], time: "dawn" },
      ],
    };
    const text = JSON.stringify(answer, (key, value: unknown) =>
      key === "speaker" ? env.key(env.tom) : value,
    );

    const read = readScriptAnswer(text, cast, "end_of_story");

    expect(read.scenes[0]?.positions).toEqual([
      { characterId: env.ida.id, side: "left", spot: "seated" },
      { characterId: env.tom.id, side: "right", spot: "standing" },
    ]);
    const brief: StoryBrief = {
      cast,
      ending: "end_of_story",
      episodeNumber: 1,
      idea: "A letter",
      language: "en",
      maxSeconds: 90,
      minSeconds: 60,
      places: new Map(),
      title: "Late letter",
      world: WORLDS.real,
    };
    expect(changePrompt(brief, read, "Shorter")).toContain(
      `"positions":${JSON.stringify(positions)}`,
    );
  });
});

describe("the picture queue", () => {
  it("draws one main picture for scenes that share it, and before the shots", async () => {
    const empty = testShot("The empty counter", []);
    prepare(scene([tomShot()], everybody()), scene([empty, tomShot()], everybody()));
    const flow = createFakePictures(folder);
    const queue = createPictureQueue({
      db: env.db,
      folder,
      onChange: () => undefined,
      pictures: flow.pictures,
    });
    const [first, second] = itemsOf("scene");
    expect(first?.drawing?.kind).toBe("scene");
    expect(second?.drawing).toEqual(first?.drawing);

    expect(await queue.draw(env.episode.id, { itemId: itemAt("shot").id })).toEqual({
      ok: false,
      problem: MAIN_FIRST,
    });
    expect(await queue.draw(env.episode.id)).toEqual({ ok: true });
    await deliver(flow);
    await vi.waitFor(() => {
      expect(flow.starts).toHaveLength(2);
    }, PATIENCE);
    await deliver(flow);
    await vi.waitFor(() => {
      expect(queue.state()).toEqual({ state: "idle" });
    }, PATIENCE);

    expect(flow.starts.map(({ request }) => request.prompt.includes("Exactly 3 people"))).toEqual([
      true,
      false,
    ]);
    const [main] = itemsOf("scene");
    if (!main?.picture) {
      throw new Error("There is no main picture");
    }
    approvePictures(env.db, env.episode.id, [{ itemId: main.id, picture: main.picture }]);
    expect(itemsOf("scene").map(({ isReady }) => isReady)).toEqual([true, true]);
  });
});
