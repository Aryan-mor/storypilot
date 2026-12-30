import { describe, expect, it } from "vitest";
import { BUILT_IN_WORLDS } from "@packages/db/worlds/worlds";
import { MAX_PROMPT_LENGTH } from "@packages/pictures/picture-limits";
import { MAX_CHARACTER_NAME_LENGTH } from "../characters/character-limits";
import { withNote } from "../pictures/with-note";
import { changedPlacePrompt, placePrompt } from "../places/place-prompt";
import { MAX_PEOPLE, TEXT_LENGTHS } from "../scripts/script-limits";
import type { World } from "../worlds/world";
import { WORLDS } from "../worlds/worlds";
import { shotPrompt } from "./prompts";

const long = (length: number): string => "x".repeat(length);

const PLACE = {
  description: long(TEXT_LENGTHS.placeDescription),
  name: long(TEXT_LENGTHS.placeName),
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
