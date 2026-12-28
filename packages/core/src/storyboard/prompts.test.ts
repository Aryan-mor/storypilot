import { describe, expect, it } from "vitest";
import { WORLD_IDS, type WorldId } from "@packages/db/worlds/worlds";
import { MAX_PROMPT_LENGTH } from "@packages/protocol/limits";
import { MAX_CHARACTER_NAME_LENGTH } from "../characters/character-limits";
import { withNote } from "../pictures/with-note";
import { changedPlacePrompt, placePrompt } from "../places/place-prompt";
import { MAX_PEOPLE, TEXT_LENGTHS } from "../scripts/script-limits";
import { shotPrompt } from "./prompts";

const long = (length: number): string => "x".repeat(length);

const PLACE = {
  description: long(TEXT_LENGTHS.placeDescription),
  name: long(TEXT_LENGTHS.placeName),
};

const longest = (world: WorldId): readonly (readonly [string, string])[] => [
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
  ["place", placePrompt({ ...PLACE, world })],
  ["changed place", changedPlacePrompt({ ...PLACE, world })],
];

describe("prompts with the longest texts", () => {
  it.each(WORLD_IDS)("fit in Flow in the %s world", (world) => {
    for (const [name, prompt] of longest(world)) {
      expect(prompt.length, name).toBeLessThanOrEqual(MAX_PROMPT_LENGTH);
    }
  });

  it("says how much to shorten a note that does not fit", () => {
    expect(() => withNote(long(MAX_PROMPT_LENGTH), "brighter")).toThrow(
      /Shorten your text by \d+ characters/,
    );
  });
});
