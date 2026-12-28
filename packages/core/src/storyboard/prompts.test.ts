import { describe, expect, it } from "vitest";
import { MAX_PROMPT_LENGTH } from "@packages/protocol/limits";
import {
  MAX_CHARACTER_NAME_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  MAX_OUTFIT_LENGTH,
} from "../characters/character-limits";
import { sheetPrompt } from "../characters/sheet-prompt";
import { withNote } from "../pictures/with-note";
import { changedPlacePrompt } from "../places/place-prompt";
import { MAX_PEOPLE, TEXT_LENGTHS } from "../scripts/script-limits";
import { shotPrompt } from "./prompts";

const long = (length: number): string => "x".repeat(length);

describe("prompts with the longest texts", () => {
  it.each([
    [
      "shot",
      shotPrompt({
        names: Array.from({ length: MAX_PEOPLE }, () => long(MAX_CHARACTER_NAME_LENGTH)),
        picture: long(TEXT_LENGTHS.picture),
        place: long(TEXT_LENGTHS.placeName),
        time: long(TEXT_LENGTHS.time),
        world: "real",
      }),
    ],
    [
      "changed place",
      changedPlacePrompt({
        description: long(TEXT_LENGTHS.placeDescription),
        name: long(TEXT_LENGTHS.placeName),
        world: "real",
      }),
    ],
    [
      "outfit sheet",
      sheetPrompt(
        {
          description: long(MAX_DESCRIPTION_LENGTH),
          name: long(MAX_CHARACTER_NAME_LENGTH),
          world: "real",
        },
        long(MAX_OUTFIT_LENGTH),
      ),
    ],
  ])("the %s prompt fits in Flow", (_name, prompt) => {
    expect(prompt.length).toBeLessThanOrEqual(MAX_PROMPT_LENGTH);
  });

  it("says how much to shorten a note that does not fit", () => {
    expect(() => withNote(long(MAX_PROMPT_LENGTH), "brighter")).toThrow(
      /Shorten your text by \d+ characters/,
    );
  });
});
