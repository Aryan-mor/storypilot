import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { insertCharacter } from "@packages/db/characters/query";
import type { Character } from "@packages/db/characters/table";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import { chooseCast, findEpisode, insertEpisode } from "@packages/db/episodes/query";
import type { Episode } from "@packages/db/episodes/table";
import { insertProject } from "@packages/db/projects/query";
import { findScript, type ScriptContent, type ShotContent } from "@packages/db/scripts/query";
import { insertStory } from "@packages/db/stories/query";
import type { Story } from "@packages/db/stories/table";
import { runCommand } from "../commands";
import { keepScript } from "../scripts/keep-script";
import { approveEpisodeScript } from "../scripts/write-script";
import { shotKind } from "./shot-kind";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");
const GONE = "0b9f4d5e-3c1a-4c57-9f0e-2d7b8a6c5e41";

let db: Database;
let episode: Episode;
let ida: Character;
let tom: Character;
let story: Story;

const shot = (picture: string, people: Character[], ...speakers: (Character | null)[]) => ({
  characters: people.map(({ id }) => ({ id, look: null })),
  lines: speakers.map((speaker) => ({ speaker: speaker?.id ?? null, style: "low", text: "Yes" })),
  motion: "static" as const,
  picture,
});

const save = (...shots: ShotContent[]): void => {
  const script: ScriptContent = {
    ending: "end_of_story",
    hook: "Now",
    looks: [],
    options: [],
    places: [{ description: "Small", name: "bakery" }],
    question: "",
    scenes: [{ place: "bakery", shots, time: "dawn" }],
  };
  keepScript(db, episode.id, { ending: "end_of_story", idea: "A letter", language: "en" }, script);
};

const shots = () => findScript(db, episode.id)?.scenes[0]?.shots ?? [];
const run = (name: string, input: unknown) => runCommand({ db }, name, input);
const ok = (name: string, input: unknown): void => {
  expect(run(name, input)).toMatchObject({ ok: true });
};
const problem = (name: string, input: unknown): string => {
  const result = run(name, input);
  return result.ok ? "" : result.problem;
};

beforeEach(() => {
  db = openDatabase(":memory:", MIGRATIONS);
  story = insertStory(db, insertProject(db, "Shop").id, "Late letter", undefined, {
    languages: ["en", "fa", "de"],
    originalLanguage: "en",
  });
  episode = insertEpisode(db, story.id);
  ida = insertCharacter(db, { description: "A tall woman, 40", name: "Ida" });
  tom = insertCharacter(db, { description: "A man, 50", name: "Tom" });
  chooseCast(db, episode.id, [ida.id, tom.id]);
});

afterEach(() => {
  closeDatabase(db);
});

describe("the kind of a shot", () => {
  it("follows who is seen speaking in the script", () => {
    save(
      shot("Ida speaks", [ida], ida, null),
      shot("Only the narrator", [ida], null),
      shot("Tom is heard, Ida is seen", [ida], tom),
      shot("Both speak", [ida, tom], tom, ida),
      shot("One of two speaks", [ida, tom], tom, tom),
    );
    expect(shots().map(shotKind)).toEqual([
      { kind: "onCamera", speaker: ida.id },
      { kind: "shared" },
      { kind: "shared" },
      { kind: "unclear" },
      { kind: "onCamera", speaker: tom.id },
    ]);
  });

  it("follows the user, until they go back to the script", () => {
    save(shot("Both speak", [ida, tom], tom, ida));
    const [{ id: shotId } = { id: GONE }] = shots();
    const kind = () => shots().map(shotKind)[0];
    ok("scripts.setShotSpeaker", { shotId, speaker: ida.id });
    expect(kind()).toEqual({ kind: "onCamera", speaker: ida.id });
    ok("scripts.setShotSpeaker", { shotId, speaker: "nobody" });
    expect(kind()).toEqual({ kind: "shared" });
    ok("scripts.setShotSpeaker", { shotId, speaker: "script" });
    expect(kind()).toEqual({ kind: "unclear" });
  });

  it("does not take a speaker that is not seen speaking there", () => {
    save(shot("Tom is heard, Ida is seen", [ida], tom));
    const [{ id: shotId } = { id: GONE }] = shots();
    for (const speaker of [ida.id, tom.id]) {
      expect(problem("scripts.setShotSpeaker", { shotId, speaker })).toContain(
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
    save(shot("Ida speaks", [ida], ida));
    const script = findScript(db, episode.id);
    if (!script) {
      throw new Error("No script");
    }
    approveEpisodeScript(db, episode.id, script.id);
    const [{ id: shotId } = { id: GONE }] = shots();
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
    save(shot("One", [ida], ida), shot("Two", [ida, tom], ida, tom), shot("Two", [ida], null));
    const [one, two] = shots();
    ok("scripts.setShotMovement", { movement: "She blinks", shotId: one?.id });
    ok("scripts.setShotSpeaker", { shotId: two?.id, speaker: tom.id });
    ok("scripts.setShotVisual", { shotId: two?.id, visual: "picture" });

    save(shot("New", [ida], ida), shot("Two", [ida, tom], ida, tom), shot("One", [ida], ida));
    expect(shots()).toMatchObject([
      { movement: "", onScreen: null, usesPicture: false },
      { onScreen: { by: "person", speaker: tom.id }, usesPicture: true },
      { movement: "She blinks" },
    ]);

    // Tom no longer speaks there, so he cannot be the one who is seen speaking.
    save(shot("Two", [ida, tom], ida));
    expect(shots()).toMatchObject([{ onScreen: null, usesPicture: true }]);
  });

  it("lose only the movement when an agent changes the picture of one shot", () => {
    save(shot("One", [ida, tom], ida, tom));
    const [{ id: shotId } = { id: GONE }] = shots();
    ok("scripts.setShotMovement", { movement: "She blinks", shotId });
    ok("scripts.setShotSpeaker", { shotId, speaker: tom.id });
    ok("scripts.saveShot", { episodeId: episode.id, motion: "push_in", shotId });
    expect(shots()).toMatchObject([{ motion: "push_in", movement: "She blinks" }]);
    ok("scripts.saveShot", { episodeId: episode.id, picture: "Another", shotId: shots()[0]?.id });
    expect(shots()).toMatchObject([
      { movement: "", onScreen: { by: "person", speaker: tom.id }, picture: "Another" },
    ]);
  });

  it("refuse words that do not fit a child in the picture", () => {
    db.$client.prepare("UPDATE characters SET kind = 'girl' WHERE id = ?").run(ida.id);
    save(shot("Ida plays", [ida], null), shot("Tom waits", [tom], null));
    const [withChild, without] = shots();
    const movement = "a romantic glance";
    expect(problem("scripts.setShotMovement", { movement, shotId: withChild?.id })).toContain(
      "Words about a child",
    );
    ok("scripts.setShotMovement", { movement, shotId: without?.id });
  });
});

describe("how the languages of a story are spoken in its videos", () => {
  const set = (input: object) => ({ id: story.id, ...input });

  it("is read with its defaults and changed one by one", () => {
    ok("stories.setSpeech", set({ language: "de", mode: "model" }));
    ok("stories.setSpeech", set({ language: "fa", spokenIn: "en" }));
    expect(run("stories.getSpeech", { id: story.id })).toEqual({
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
