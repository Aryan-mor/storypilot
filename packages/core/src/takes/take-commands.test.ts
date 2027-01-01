import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase } from "@packages/db/database";
import { findEpisode } from "@packages/db/episodes/query";
import { findScript } from "@packages/db/scripts/query";
import { runCommand } from "../commands";
import { shotKind } from "./shot-kind";
import { createTestEpisode, testShot, type TestEpisode } from "./test-episode";

const GONE = "0b9f4d5e-3c1a-4c57-9f0e-2d7b8a6c5e41";

let test: TestEpisode;

const run = (name: string, input: unknown) => runCommand({ db: test.db }, name, input);
const ok = (name: string, input: unknown): void => {
  expect(run(name, input)).toMatchObject({ ok: true });
};
const problem = (name: string, input: unknown): string => {
  const result = run(name, input);
  return result.ok ? "" : result.problem;
};
const firstShot = () => test.shots()[0]?.id ?? GONE;

beforeEach(() => {
  test = createTestEpisode();
});

afterEach(() => {
  closeDatabase(test.db);
});

describe("the kind of a shot", () => {
  it("follows who is seen speaking in the script, and the one with most lines of two", () => {
    const { ida, save, shots, tom } = test;
    save(
      testShot("Ida speaks", [ida], ida, null),
      testShot("Only the narrator", [ida], null),
      testShot("Tom is heard, Ida is seen", [ida], tom),
      testShot("Both speak", [ida, tom], tom, ida),
      testShot("One of two speaks", [ida, tom], tom, tom),
      testShot("One of two speaks more", [ida, tom], tom, ida, ida),
    );
    expect(shots().map(shotKind)).toEqual([
      { kind: "onCamera", speaker: ida.id },
      { kind: "shared" },
      { kind: "shared" },
      { kind: "onCamera", speaker: tom.id },
      { kind: "onCamera", speaker: tom.id },
      { kind: "onCamera", speaker: ida.id },
    ]);
  });

  it("follows the user, until they go back to the script", () => {
    const { ida, save, shots, tom } = test;
    save(testShot("Both speak", [ida, tom], tom, ida));
    const shotId = firstShot();
    const kind = () => shots().map(shotKind)[0];
    ok("scripts.setShotSpeaker", { shotId, speaker: ida.id });
    expect(kind()).toEqual({ kind: "onCamera", speaker: ida.id });
    ok("scripts.setShotSpeaker", { shotId, speaker: "nobody" });
    expect(kind()).toEqual({ kind: "shared" });
    ok("scripts.setShotSpeaker", { shotId, speaker: "script" });
    expect(kind()).toEqual({ kind: "onCamera", speaker: tom.id });
  });

  it("does not take a speaker that is not seen speaking there", () => {
    const { ida, save, tom } = test;
    save(testShot("Tom is heard, Ida is seen", [ida], tom));
    for (const speaker of [ida.id, tom.id]) {
      expect(problem("scripts.setShotSpeaker", { shotId: firstShot(), speaker })).toContain(
        "not in the picture",
      );
    }
    expect(problem("scripts.setShotSpeaker", { shotId: GONE, speaker: "nobody" })).toContain(
      "no shot with this id",
    );
  });
});

describe("the choices for the videos of an episode", () => {
  it("keep the approval and the ids of the script", () => {
    const { approveScript, db, episode, ida, save, shots } = test;
    save(testShot("Ida speaks", [ida], ida));
    approveScript();
    const shotId = firstShot();
    ok("episodes.setVisuals", { id: episode.id, visuals: "video" });
    ok("scripts.setShotMovement", { movement: " She blinks once. ", shotId });
    ok("scripts.setShotVisual", { shotId, visual: "picture" });
    expect(findEpisode(db, episode.id)).toMatchObject({ visuals: "video" });
    expect(shots()).toMatchObject([
      { id: shotId, movement: "She blinks once.", usesPicture: true },
    ]);
    expect(findScript(db, episode.id)?.approvedAt).not.toBeNull();
    ok("scripts.setShotVisual", { shotId, visual: "video" });
    expect(shots()[0]?.usesPicture).toBe(false);
  });

  it("stay with a shot whose picture has the same words in a new script", () => {
    const { ida, save, shots, tom } = test;
    save(
      testShot("One", [ida], ida),
      testShot("Two", [ida, tom], ida, tom),
      testShot("Two", [ida], null),
    );
    const [one, two] = shots();
    ok("scripts.setShotMovement", { movement: "She blinks", shotId: one?.id });
    ok("scripts.setShotSpeaker", { shotId: two?.id, speaker: tom.id });
    ok("scripts.setShotVisual", { shotId: two?.id, visual: "picture" });

    save(
      testShot("New", [ida], ida),
      testShot("Two", [ida, tom], ida, tom),
      testShot("One", [ida], ida),
    );
    expect(shots()).toMatchObject([
      { movement: "", onScreen: null, usesPicture: false },
      { onScreen: { by: "person", speaker: tom.id }, usesPicture: true },
      { movement: "She blinks" },
    ]);

    // Tom no longer speaks there, so he cannot be the one who is seen speaking.
    save(testShot("Two", [ida, tom], ida));
    expect(shots()).toMatchObject([{ onScreen: null, usesPicture: true }]);
  });

  it("lose only the movement when an agent changes the picture of one shot", () => {
    const { episode, ida, save, shots, tom } = test;
    save(testShot("One", [ida, tom], ida, tom));
    ok("scripts.setShotMovement", { movement: "She blinks", shotId: firstShot() });
    ok("scripts.setShotSpeaker", { shotId: firstShot(), speaker: tom.id });
    ok("scripts.saveShot", { episodeId: episode.id, motion: "push_in", shotId: firstShot() });
    expect(shots()).toMatchObject([{ motion: "push_in", movement: "She blinks" }]);
    ok("scripts.saveShot", { episodeId: episode.id, picture: "Another", shotId: firstShot() });
    expect(shots()).toMatchObject([
      { movement: "", onScreen: { by: "person", speaker: tom.id }, picture: "Another" },
    ]);
  });

  it("refuse words that do not fit a child in the picture", () => {
    const { db, ida, save, shots, tom } = test;
    db.$client.prepare("UPDATE characters SET kind = 'girl' WHERE id = ?").run(ida.id);
    save(testShot("Ida plays", [ida], null), testShot("Tom waits", [tom], null));
    const [withChild, without] = shots();
    const movement = "a romantic glance";
    expect(problem("scripts.setShotMovement", { movement, shotId: withChild?.id })).toContain(
      "Words about a child",
    );
    ok("scripts.setShotMovement", { movement, shotId: without?.id });
  });
});

describe("how the languages of a story are spoken in its videos", () => {
  const set = (input: object) => ({ id: test.story.id, ...input });

  it("is read with its defaults and changed one by one", () => {
    ok("stories.setSpeech", set({ language: "de", mode: "model" }));
    ok("stories.setSpeech", set({ language: "fa", spokenIn: "en" }));
    expect(run("stories.getSpeech", { id: test.story.id })).toEqual({
      ok: true,
      value: [
        { language: "en", mode: "model", spokenIn: "en" },
        { language: "fa", mode: "recording", spokenIn: "en" },
        { language: "de", mode: "model", spokenIn: "de" },
      ],
    });
  });

  it("is refused for a language that is not there, and for a chain", () => {
    expect(problem("stories.setSpeech", set({ language: "tr", mode: "model" }))).toContain(
      "does not use Turkish",
    );
    expect(problem("stories.setSpeech", set({ language: "fa", spokenIn: "tr" }))).toContain(
      "does not use Turkish",
    );
    expect(problem("stories.setSpeech", set({ language: "fa" }))).toContain(
      "Give mode or spokenIn",
    );
    ok("stories.setSpeech", set({ language: "fa", spokenIn: "en" }));
    expect(problem("stories.setSpeech", set({ language: "en", spokenIn: "de" }))).toContain("pair");
    expect(problem("stories.setSpeech", set({ language: "de", spokenIn: "fa" }))).toContain("pair");
    ok("stories.setSpeech", set({ language: "de", spokenIn: "en" }));
  });
});
