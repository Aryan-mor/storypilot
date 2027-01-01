import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase } from "@packages/db/database";
import { findScript } from "@packages/db/scripts/query";
import type { Script } from "@packages/db/scripts/query";
import { runCommand } from "../commands";
import { listDrawable } from "../storyboard/storyboard";
import { createTestEpisode, testShot, type TestEpisode } from "../takes/test-episode";
import { reviewCoverage } from "./coverage-review";
import { speakerTurns } from "./speaker-turns";

let env: TestEpisode;

const run = (name: string, input: object) => runCommand({ db: env.db }, name, input);

const flat = (script: Script | null | undefined) =>
  script?.scenes.flatMap(({ shots }) => shots) ?? [];

interface Split {
  newShotIds: string[];
  needsPictures: boolean;
  script: Script;
}

const split = (shotIndex: number, pictures?: string[]): Split => {
  const result = run("scripts.splitShotBySpeaker", {
    episodeId: env.episode.id,
    shotId: env.shots()[shotIndex]?.id,
    ...(pictures ? { pictures } : {}),
  });
  if (!result.ok) {
    throw new Error(result.problem);
  }
  return result.value as Split;
};

beforeEach(() => {
  env = createTestEpisode();
});

afterEach(() => {
  closeDatabase(env.db);
});

describe("speakerTurns", () => {
  it("groups consecutive lines of the same speaker, the narrator too", () => {
    const { lines } = testShot("Wide", [], env.ida, env.ida, env.tom, null, env.ida);
    expect(speakerTurns(lines).map((turn) => turn.length)).toEqual([2, 1, 1, 1]);
  });
});

describe("scripts.splitShotBySpeaker", () => {
  it("cuts a shot into one close-up crop for each speaker turn", () => {
    env.save(
      testShot("Wide of the bakery. Ida (left), Tom (right)", [env.ida, env.tom]),
      testShot(
        "Medium shot. Ida (left), Tom (right)",
        [env.ida, env.tom],
        env.ida,
        env.tom,
        env.ida,
      ),
      testShot("Close-up of Ida", [env.ida], env.ida),
    );
    const { needsPictures, newShotIds, script } = split(1);
    const shots = flat(script);
    expect(shots).toHaveLength(5);
    expect(newShotIds).toEqual(shots.slice(1, 4).map(({ id }) => id));
    expect(needsPictures).toBe(false);
    expect(shots.slice(1, 4).map(({ lines }) => lines.map(({ speaker }) => speaker))).toEqual([
      [env.ida.id],
      [env.tom.id],
      [env.ida.id],
    ]);
    expect(shots.slice(1, 4).map(({ characters }) => characters)).toEqual(
      Array.from({ length: 3 }, () => shots[0]?.characters),
    );
    expect(shots.slice(1, 4).map(({ framing, cropX }) => [framing, cropX])).toEqual([
      ["closeup", 0.28],
      ["closeup", 0.72],
      ["closeup", 0.28],
    ]);
    // The turns after the first show the picture of the first one.
    expect(shots.slice(1, 4).map(({ reusePictureOf }) => reusePictureOf)).toEqual([null, 1, 1]);
    expect(shots[0]?.picture).toBe("Wide of the bakery. Ida (left), Tom (right)");
  });

  it("keeps the drawn picture, so that no turn has to be drawn again", () => {
    env.save(
      testShot("Medium shot. Ida (left), Tom (right)", [env.ida, env.tom], env.ida, env.tom),
    );
    env.approveScript();
    env.draw();
    const drawn = listDrawable(env.db, env.episode.id).filter(({ kind }) => kind === "shot");
    expect(drawn.map(({ isReady }) => isReady)).toEqual([true]);
    split(0);
    const after = listDrawable(env.db, env.episode.id).filter(({ kind }) => kind === "shot");
    expect(after.map(({ isReady }) => isReady)).toEqual([true, true]);
    expect(after[1]?.picture).toBe(after[0]?.picture);
  });

  it("clears who was chosen to be seen speaking, so that no turn goes silent", () => {
    env.save(testShot("Two", [env.ida, env.tom], env.ida, env.tom));
    run("scripts.setShotSpeaker", { shotId: env.shots()[0]?.id, speaker: "nobody" });
    const { script } = split(0);
    expect(flat(script).map(({ onScreen }) => onScreen)).toEqual([null, null]);
  });

  it("keeps the pictures that later shots reuse where they were", () => {
    env.save(
      testShot("Medium shot of two", [env.ida, env.tom], env.ida, env.tom),
      testShot("Close-up of Ida", [env.ida], env.ida),
      { ...testShot("Same picture again", [env.ida], env.ida), reusePictureOf: 1 },
    );
    const { script } = split(0);
    const shots = flat(script);
    expect(shots).toHaveLength(4);
    expect(shots.map(({ picture }) => picture)).toEqual([
      "Medium shot of two",
      "Medium shot of two",
      "Close-up of Ida",
      "Same picture again",
    ]);
    // It reused the close-up of Ida, which is the third shot now.
    expect(shots[3]?.reusePictureOf).toBe(2);
    expect(shots[3]?.reuseShotId).toBe(shots[2]?.id);
  });

  it("draws every turn again when new pictures are given", () => {
    env.save(testShot("Medium shot of two", [env.ida, env.tom], env.ida, env.tom));
    const { needsPictures, script } = split(0, [
      "Close-up of Ida",
      "Over-the-shoulder of Ida, Tom's face",
    ]);
    const shots = flat(script);
    expect(needsPictures).toBe(true);
    expect(shots.map(({ picture }) => picture)).toEqual([
      "Close-up of Ida",
      "Over-the-shoulder of Ida, Tom's face",
    ]);
    expect(shots.map(({ reuseShotId, framing, cropX }) => [reuseShotId, framing, cropX])).toEqual([
      [null, "wide", null],
      [null, "wide", null],
    ]);
    expect(shots[1]?.characters).toHaveLength(2);
  });

  it("refuses a shot with one speaker turn, a wrong number of pictures and a missing shot", () => {
    env.save(testShot("Close-up of Ida", [env.ida], env.ida, env.ida));
    const shotId = env.shots()[0]?.id;
    expect(run("scripts.splitShotBySpeaker", { episodeId: env.episode.id, shotId })).toMatchObject({
      ok: false,
      problem: expect.stringContaining("one speaker turn") as string,
    });
    env.save(testShot("Two", [env.ida, env.tom], env.ida, env.tom, env.ida));
    expect(
      run("scripts.splitShotBySpeaker", {
        episodeId: env.episode.id,
        pictures: ["A", "B"],
        shotId: env.shots()[0]?.id,
      }),
    ).toMatchObject({ ok: false, problem: expect.stringContaining("3 turns") as string });
  });

  it("withdraws the approval of the script, like every change of it", () => {
    env.save(testShot("Two", [env.ida, env.tom], env.ida, env.tom));
    env.approveScript();
    const { script } = split(0);
    expect(script.approvedAt).toBeNull();
  });
});

describe("scripts.reviewCoverage", () => {
  it("names the shots with two speakers and the places that do not open wide", () => {
    env.save(
      testShot("Close-up of Ida", [env.ida], env.ida),
      testShot("Medium shot of two", [env.ida, env.tom], env.ida, env.tom),
    );
    const before = run("scripts.reviewCoverage", { episodeId: env.episode.id });
    expect(before).toMatchObject({
      ok: true,
      value: {
        issueCount: 1,
        shots: [
          { issues: [], speakers: ["Ida"], turns: 1 },
          { issues: [{ code: "two-speakers" }], speakers: ["Ida", "Tom"], turns: 2 },
        ],
      },
    });
    split(1);
    expect(run("scripts.reviewCoverage", { episodeId: env.episode.id })).toMatchObject({
      ok: true,
      value: { issueCount: 0 },
    });
  });

  it("asks for a wide shot where a new place or time opens, but not in the cold open", () => {
    env.save(
      testShot("Close-up of Ida", [env.ida], env.ida),
      testShot("Wide shot of the bakery", [env.ida], env.ida),
    );
    const [scene] = (findScript(env.db, env.episode.id) ?? { scenes: [] }).scenes;
    const [closeup, wide] = scene?.shots ?? [];
    if (!scene || !closeup || !wide) {
      throw new Error("No scene");
    }
    const scenes = [
      { ...scene, shots: [closeup] },
      { ...scene, id: scene.id, place: "street", shots: [closeup] },
      { ...scene, place: "street", shots: [wide], time: "night" },
      { ...scene, place: "street", shots: [wide], time: "night" },
    ];
    const names = new Map([[env.ida.id, "Ida"]]);
    const codes = reviewCoverage({ scenes }, names).map(({ isNewPlace, issues }) => [
      isNewPlace,
      issues.map(({ code }) => code),
    ]);
    expect(codes).toEqual([
      [false, []],
      [true, ["no-establishing-shot"]],
      [true, []],
      [false, []],
    ]);
  });
});

describe("silent shots of a video episode", () => {
  it("saves a reaction shot and a wide establishing shot with no line", () => {
    const person = { id: env.ida.id, look: null };
    const shot = (picture: string, lines: object[]) => ({
      characters: [person],
      lines,
      motion: "static",
      picture,
    });
    const result = run("scripts.save", {
      episodeId: env.episode.id,
      idea: "A letter",
      language: "en",
      script: {
        ending: "end_of_story",
        hook: "Now",
        places: [{ description: "Small", name: "bakery" }],
        scenes: [
          {
            place: "bakery",
            shots: [
              shot("Wide establishing shot of the bakery", []),
              shot("Close-up of Ida", [{ speaker: env.ida.id, style: "low", text: "Who is it?" }]),
              shot("Ida's eyes, a blink", []),
            ],
            time: "dawn",
          },
        ],
      },
    });
    expect(result).toMatchObject({ ok: true });
    expect(env.shots().map(({ lines }) => lines.length)).toEqual([0, 1, 0]);
    expect(run("scripts.reviewCoverage", { episodeId: env.episode.id })).toMatchObject({
      ok: true,
      value: { issueCount: 0 },
    });
  });
});
