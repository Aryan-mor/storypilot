import { describe, expect, it } from "vitest";
import { characterIdSchema } from "@packages/db/characters/character-id";
import { BUILT_IN_WORLDS } from "@packages/db/worlds/worlds";
import { MAX_PROMPT_LENGTH } from "@packages/pictures/picture-limits";
import { MAX_CHARACTER_NAME_LENGTH } from "../characters/character-limits";
import { withNote } from "../pictures/with-note";
import { changedPlacePrompt, placePrompt } from "../places/place-prompt";
import { MAX_PEOPLE, TEXT_LENGTHS } from "../scripts/script-limits";
import type { World } from "../worlds/world";
import { WORLDS } from "../worlds/worlds";
import { scenePrompt, shotPrompt } from "./prompts";

const long = (length: number): string => "x".repeat(length);

const PLACE = {
  description: long(TEXT_LENGTHS.placeDescription),
  name: long(TEXT_LENGTHS.placeName),
};

const LONGEST_POSITIONS = Array.from({ length: MAX_PEOPLE }, () => ({
  characterId: characterIdSchema.parse("3f0c4b1e-8f3a-4c57-9f0e-2d7b8a6c5e41"),
  name: long(MAX_CHARACTER_NAME_LENGTH),
  side: "center" as const,
  spot: long(TEXT_LENGTHS.spot),
}));

const longestWords = (world: World) => ({
  place: long(TEXT_LENGTHS.placeName),
  time: long(TEXT_LENGTHS.time),
  world,
});

/** `subjects` of the people are in the shot, and the sheets of the others are sent too. */
const longestLockedShot = (world: World, subject: "adult" | "child", subjects: number): string => {
  const names = LONGEST_POSITIONS.map(({ name }) => name);
  return shotPrompt({
    ...longestWords(world),
    croppable: true,
    lock: {
      background: names.slice(subjects),
      positions: LONGEST_POSITIONS.map((position, index) => ({
        ...position,
        isShown: index === 0,
      })),
    },
    names: names.slice(0, subjects),
    picture: long(TEXT_LENGTHS.picture),
    subjects: names.slice(0, subjects).map(() => subject),
  });
};

const longest = (world: World): readonly (readonly [string, string])[] => [
  [
    "shot",
    shotPrompt({
      names: Array.from({ length: MAX_PEOPLE }, () => long(MAX_CHARACTER_NAME_LENGTH)),
      picture: long(TEXT_LENGTHS.picture),
      place: long(TEXT_LENGTHS.placeName),
      time: long(TEXT_LENGTHS.time),
      world,
    }),
  ],
  ["locked shot of one", longestLockedShot(world, "adult", 1)],
  ["locked shot of one child", longestLockedShot(world, "child", 1)],
  ["locked shot of everybody", longestLockedShot(world, "adult", MAX_PEOPLE)],
  ["locked shot of children", longestLockedShot(world, "child", MAX_PEOPLE)],
  [
    "main picture",
    scenePrompt({
      ...longestWords(world),
      positions: LONGEST_POSITIONS,
      subjects: LONGEST_POSITIONS.map(() => "child"),
    }),
  ],
  ["place", placePrompt(world, PLACE)],
  ["changed place", changedPlacePrompt(world, PLACE)],
];

describe("prompts with the longest texts", () => {
  it.each(BUILT_IN_WORLDS)("fit in Flow in the %s world", (world) => {
    for (const [name, prompt] of longest(WORLDS[world])) {
      expect(prompt.length, name).toBeLessThanOrEqual(MAX_PROMPT_LENGTH);
    }
  });

  it("says how much to shorten a prompt that does not fit, with or without a note", () => {
    const shorten = /\d+ characters too long/;
    expect(() => withNote(long(MAX_PROMPT_LENGTH), "brighter")).toThrow(shorten);
    expect(() => withNote(long(MAX_PROMPT_LENGTH + 1), undefined)).toThrow(shorten);
    expect(withNote(long(MAX_PROMPT_LENGTH), undefined)).toHaveLength(MAX_PROMPT_LENGTH);
  });
});

describe("the lock of a shot", () => {
  const person = (name: string, side: "center" | "left" | "right", isShown = false) => ({
    characterId: characterIdSchema.parse("3f0c4b1e-8f3a-4c57-9f0e-2d7b8a6c5e41"),
    isShown,
    name,
    side,
    spot: `seated ${side}.`,
  });

  const locked = (
    names: string[],
    positions: ReturnType<typeof person>[],
    background: string[] = [],
  ): string =>
    shotPrompt({
      lock: { background, positions },
      names,
      picture: "Close-up",
      place: "cafe",
      time: "noon",
      world: WORLDS.real,
    });

  it("says who else is there, to which side, and that their seat is never empty", () => {
    const prompt = locked(
      ["Victoria"],
      [person("Olivia", "left"), person("Victoria", "center", true), person("Adrian", "right")],
    );
    expect(prompt).toContain(
      "Olivia (left): seated left; Victoria (center): seated center; Adrian (right): seated right.",
    );
    expect(prompt).toContain("The subjects of this picture: Victoria.");
    expect(prompt).toContain(
      "Also there, each still in their own place: Olivia (to the left), Adrian (to the right).",
    );
    expect(prompt).toContain("Image 2: Main picture of this scene, with everyone in place (cafe).");
    expect(prompt).toContain("whoever belongs there is in it");
    expect(prompt).toContain("Their place is never shown empty");
  });

  it("labels the sheets of the others, which are sent after those of the subjects", () => {
    const positions = [
      person("Olivia", "left"),
      person("Victoria", "center"),
      person("Adrian", "right", true),
    ];
    const prompt = locked(["Adrian"], positions, ["Olivia", "Victoria"]);
    expect(prompt).toContain("Image 1: Adrian outfit reference (turnaround sheet).");
    expect(prompt).toContain("Image 3: Victoria outfit reference (turnaround sheet).");
    expect(prompt).toContain("Image 4: Main picture of this scene");
    expect(prompt).toContain("their own sheet: Olivia in Image 2, Victoria in Image 3.");
    expect(prompt).toContain("The subjects of this picture: Adrian.");
    expect(locked(["Adrian"], positions)).not.toContain("their own sheet");
  });

  it("says who is between those in the picture, and leaves the lines out for nobody", () => {
    const three = (middle: boolean) => [
      person("Olivia", "left", true),
      person("Victoria", "center", middle),
      person("Adrian", "right", true),
    ];
    expect(locked(["Olivia", "Adrian"], three(false))).toContain("Victoria (between them).");
    expect(locked(["Olivia", "Victoria", "Adrian"], three(true))).not.toContain("Also there");
  });

  it("keeps the sides when somebody without a position is in the picture too", () => {
    const prompt = locked(
      ["Victoria", "Waiter"],
      [person("Olivia", "left"), person("Victoria", "center", true), person("Adrian", "right")],
    );
    expect(prompt).toContain("The subjects of this picture: Victoria, Waiter.");
    expect(prompt).toContain("Waiter has no fixed position: place them as the scene text says.");
    expect(prompt).not.toContain("Victoria has no fixed position");
    expect(prompt).toContain("Olivia (to the left), Adrian (to the right).");
    expect(prompt).toContain("the scene text wins.");
  });

  it("names the others without a side when nobody in the picture has a position", () => {
    const prompt = locked(["Waiter"], [person("Olivia", "left"), person("Adrian", "right")]);
    expect(prompt).toContain("The subjects of this picture: Waiter.");
    expect(prompt).toContain("Also there, each still in their own place: Olivia, Adrian.");
  });
});
