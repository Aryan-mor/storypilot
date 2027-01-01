import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import { insertProject } from "@packages/db/projects/query";
import { insertStory } from "@packages/db/stories/query";
import type { StoryId } from "@packages/db/stories/story-id";
import { runCommand } from "../../commands";
import { sequenceScriptSchema, type SequenceScript } from "../../scripts/sequence-import";
import { checkDialogueCoverage } from "./dialogue-coverage";
import { checkFirstLine } from "./first-line-timing";
import { runImportChecks } from "./run-import-checks";
import { checkSilentStretches } from "./silent-stretch";
import { buildTimeline } from "./timeline";
import { checkWardrobeConflicts } from "./wardrobe-conflicts";

const like = (value: object): object => expect.objectContaining(value) as object;
const text = (part: string): string => expect.stringContaining(part) as string;

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../../db/migrations");

interface LineSpec {
  end: number;
  speaker?: string;
  start: number;
}

const sequence = (
  id: string,
  durationSec: number,
  lines: readonly LineSpec[] = [],
  more: Record<string, unknown> = {},
) => ({
  durationSec,
  lines: lines.map(({ end, speaker = "Olivia", start }, index) => ({
    en: "Wait.",
    endSec: end,
    lineId: `${id}-L${String(index + 1)}`,
    speaker,
    startSec: start,
    style: "tense",
  })),
  location: "Hall",
  sequenceId: id,
  startFrame: "A hall.",
  storyDay: "Day A",
  ...more,
});

const script = (sequences: readonly object[], continuityBible: object = {}): SequenceScript =>
  sequenceScriptSchema.parse({
    continuityBible,
    meta: { ending: "to_be_continued", hook: "She came back.", teaser: "What now?" },
    sequences,
  });

const timelineOf = (sequences: readonly object[]) => buildTimeline(script(sequences).sequences);

describe("silent stretch", () => {
  it("warns about a gap between two lines longer than 4 seconds, across sequences", () => {
    const timeline = timelineOf([
      sequence("S01", 6, [{ end: 2, start: 0.5 }]),
      sequence("S02", 6, []),
      sequence("S03", 4, [{ end: 3, start: 1 }]),
    ]);
    const warnings = checkSilentStretches(timeline);
    expect(warnings).toEqual([
      like({
        check: "silent-stretch",
        message: text("S01 to S03"),
        sequenceId: "S01",
      }),
    ]);
  });

  it("warns about silence after the last line", () => {
    const warnings = checkSilentStretches(
      timelineOf([sequence("S01", 10, [{ end: 2, start: 0.5 }])]),
    );
    expect(warnings).toHaveLength(1);
    expect(warnings[0]?.message).toContain("8.0 s");
  });

  it("accepts a gap of exactly 4 seconds and overlapping lines", () => {
    const timeline = timelineOf([
      sequence("S01", 7, [
        { end: 3, start: 0 },
        { end: 3.5, start: 2 },
        { end: 7, start: 6.9 },
      ]),
    ]);
    expect(checkSilentStretches(timeline)).toEqual([]);
  });

  it("leaves the start of the episode to the check of the first line", () => {
    expect(
      checkSilentStretches(timelineOf([sequence("S01", 9, [{ end: 8.5, start: 6 }])])),
    ).toEqual([]);
  });
});

describe("first line timing", () => {
  it("accepts a hook that speaks within 3 seconds and has dialogue in 15", () => {
    expect(checkFirstLine(timelineOf([sequence("S01", 8, [{ end: 2, start: 0.8 }])]))).toEqual([]);
  });

  it("warns when the first line starts after 3 seconds", () => {
    const warnings = checkFirstLine(timelineOf([sequence("S01", 8, [{ end: 6, start: 3.5 }])]));
    expect(warnings).toEqual([
      like({
        check: "first-line-timing",
        message: text("3.5 s"),
        sequenceId: "S01",
      }),
    ]);
  });

  it("counts the time of earlier sequences", () => {
    const warnings = checkFirstLine(
      timelineOf([sequence("S01", 5), sequence("S02", 5, [{ end: 2, start: 0.5 }])]),
    );
    expect(warnings[0]?.message).toContain("5.5 s");
    expect(warnings[0]?.sequenceId).toBe("S02");
  });

  it("warns when only the narrator speaks in the first 15 seconds", () => {
    const warnings = checkFirstLine(
      timelineOf([
        sequence("S01", 20, [
          { end: 2, speaker: "Narrator", start: 1 },
          { end: 19, start: 16 },
        ]),
      ]),
    );
    expect(warnings).toEqual([like({ message: text("No character speaks") })]);
  });

  it("warns when nobody speaks at all", () => {
    expect(checkFirstLine(timelineOf([sequence("S01", 8)]))).toEqual([
      like({ message: text("no spoken line") }),
    ]);
  });
});

describe("dialogue coverage", () => {
  const talk = (speaker: string, start: number) => ({ end: start + 1, speaker, start });

  it("warns when two characters speak in one sequence", () => {
    const { sequences } = script([
      sequence("S01", 6, [talk("Olivia", 0.5), talk("Damon", 2.5), talk("Olivia", 4)]),
    ]);
    expect(checkDialogueCoverage(sequences)).toEqual([
      like({ check: "dialogue-coverage", message: text("Olivia and Damon"), sequenceId: "S01" }),
    ]);
  });

  it("accepts one speaker in each sequence, and a narrator beside a speaker", () => {
    const { sequences } = script([
      sequence("S01", 4, [talk("Olivia", 0.5)]),
      sequence("S02", 4, [talk("Damon", 0.5), talk("Narrator", 2)]),
    ]);
    expect(checkDialogueCoverage(sequences)).toEqual([]);
  });

  it("warns when a new place opens on a close shot, but not the cold open or a wide one", () => {
    const { sequences } = script([
      sequence("S01", 4, [], { cameraFraming: "Close-up of Olivia" }),
      sequence("S02", 4, [], { cameraFraming: "Close-up of Damon" }),
      sequence("S03", 4, [], { cameraFraming: "Close-up of the waiter", location: "Bar" }),
      sequence("S04", 4, [], { cameraFraming: "Wide establishing shot", location: "Street" }),
    ]);
    expect(checkDialogueCoverage(sequences)).toEqual([
      like({ message: text("Open it with a wide establishing shot"), sequenceId: "S03" }),
    ]);
  });
});

const wardrobe = (clothes: string, more: Record<string, unknown> = {}, extra: object = {}) => {
  const input = script(
    [
      sequence("S01", 5, [{ end: 2, start: 1 }], {
        characters: [{ clothes, name: "Olivia", position: "left", ...more }],
        ...extra,
      }),
    ],
    {},
  );
  return checkWardrobeConflicts(input, input.sequences);
};

describe("clothes and state contradictions", () => {
  it("warns about barefoot with shoes in the same sequence", () => {
    const warnings = wardrobe("white dress, barefoot", {
      hairAndMakeup: "wearing black high heels",
    });
    expect(warnings).toEqual([
      like({
        character: "Olivia",
        check: "wardrobe-conflict",
        message: text("barefoot and wearing shoes"),
        sequenceId: "S01",
      }),
    ]);
  });

  it("does not count 'no shoes' or shoes carried in a hand as worn shoes", () => {
    expect(wardrobe("white dress, no shoes")).toEqual([]);
    expect(wardrobe("white dress, barefoot, carrying her heels")).toEqual([]);
    expect(wardrobe("white dress, barefoot, shoes in her hand")).toEqual([]);
  });

  it("warns about sunglasses on the face and also on a chain or in the hand", () => {
    expect(
      wardrobe("black coat, wearing dark sunglasses", {
        hairAndMakeup: "sunglasses hooked on her collar",
      }),
    ).toHaveLength(1);
    expect(
      wardrobe("sunglasses on her face", { hairAndMakeup: "sunglasses in her hand" }),
    ).toHaveLength(1);
  });

  it("accepts sunglasses that stay in one state", () => {
    expect(wardrobe("black coat, wearing a dress and sunglasses hooked on her collar")).toEqual([]);
    expect(wardrobe("wearing dark sunglasses", { hairAndMakeup: "red lipstick" })).toEqual([]);
  });

  it("warns about different numbers of earrings", () => {
    const warnings = wardrobe("gold hoops, both earrings visible", {
      hairAndMakeup: "one small earring in the left ear",
    });
    expect(warnings).toEqual([
      like({
        message: text("different numbers of earrings"),
      }),
    ]);
  });

  it("accepts the same number of earrings said twice", () => {
    expect(
      wardrobe("a pair of gold earrings", { hairAndMakeup: "both earrings catch the light" }),
    ).toEqual([]);
  });

  it("reads the continuity bible of the day and the sentences about the character", () => {
    const input = script(
      [
        sequence("S01", 5, [{ end: 2, start: 1 }], {
          characters: [
            { name: "Olivia", position: "left" },
            { name: "Damon", position: "right" },
          ],
          startFrame: "Olivia stands in black heels. Damon is barefoot.",
        }),
      ],
      {
        outfitsByDay: [
          { character: "Olivia", clothes: "barefoot in a robe", dayId: "Day A", lookName: "Home" },
        ],
      },
    );
    const warnings = checkWardrobeConflicts(input, input.sequences);
    expect(warnings).toEqual([like({ character: "Olivia" })]);
  });

  it("does not give the shoes of one character to another", () => {
    const input = script([
      sequence("S01", 5, [{ end: 2, start: 1 }], {
        characters: [
          { clothes: "barefoot", name: "Olivia", position: "left" },
          { clothes: "suit", name: "Damon", position: "right" },
        ],
        startFrame: "Olivia stands near Damon in leather shoes.",
      }),
    ]);
    expect(checkWardrobeConflicts(input, input.sequences)).toEqual([]);
  });

  it("does not compare different sequences", () => {
    const input = script([
      sequence("S01", 5, [], {
        characters: [{ clothes: "barefoot", name: "Olivia", position: "left" }],
      }),
      sequence("S02", 5, [], {
        characters: [{ clothes: "black heels", name: "Olivia", position: "left" }],
      }),
    ]);
    expect(checkWardrobeConflicts(input, input.sequences)).toEqual([]);
  });
});

describe("running the checks for a story", () => {
  let db: Database;
  let storyId: StoryId;

  beforeEach(() => {
    db = openDatabase(":memory:", MIGRATIONS);
    storyId = insertStory(db, insertProject(db, "Shop").id, "Letter").id;
  });

  afterEach(() => {
    closeDatabase(db);
  });

  const BAD = script([
    sequence("S01", 12, [{ end: 6, start: 4 }], {
      characters: [{ clothes: "barefoot in black heels", name: "Olivia", position: "left" }],
    }),
    sequence("S_CTA", 8, [{ end: 7, speaker: "Narrator", start: 0 }], { storyDay: "CTA" }),
  ]);

  const checksOf = () =>
    runImportChecks(db, storyId, BAD)
      .map(({ check }) => check)
      .toSorted();

  it("runs every check of the skills that are on, and skips the closing sequence", () => {
    expect(checksOf()).toEqual(["first-line-timing", "silent-stretch", "wardrobe-conflict"]);
  });

  it.each([
    ["hook-first-15-seconds", "first-line-timing"],
    ["pacing-no-long-silence", "silent-stretch"],
    ["wardrobe-by-story-day", "wardrobe-conflict"],
  ])("skips the check of %s while the skill is off for the story", (slug, check) => {
    runCommand({ db }, "helperSkills.setEnabled", { enabled: false, slug, storyId });
    expect(checksOf()).not.toContain(check);
    expect(checksOf()).toHaveLength(2);
  });

  it("returns the warnings from the import and still saves the script", async () => {
    const { createTestEpisode } = await import("../../takes/test-episode");
    const env = createTestEpisode();
    try {
      const result = runCommand({ db: env.db }, "scripts.importSequences", {
        episodeId: env.episode.id,
        idea: "Test",
        sequenceScript: {
          continuityBible: { newPlaces: [{ description: "A porch", name: "Exterior" }] },
          meta: { ending: "to_be_continued", hook: "She came back.", teaser: "What now?" },
          sequences: [
            {
              characters: [{ name: env.ida.name, position: "center" }],
              durationSec: 9,
              lines: [],
              location: "Exterior",
              sequenceId: "S01",
              startFrame: `${env.ida.name} stands in the rain.`,
            },
          ],
        },
      });
      expect(result).toMatchObject({
        ok: true,
        value: {
          script: { scenes: [{ shots: [{}] }] },
          warnings: [like({ check: "first-line-timing", sequenceId: "S01" })],
        },
      });
    } finally {
      closeDatabase(env.db);
    }
  });
});
