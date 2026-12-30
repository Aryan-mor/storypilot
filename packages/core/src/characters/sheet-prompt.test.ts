import { describe, expect, it } from "vitest";
import { BUILT_IN_WORLDS } from "@packages/db/worlds/worlds";
import { MAX_PROMPT_LENGTH } from "@packages/pictures/picture-limits";
import { MAX_PICTURE_NOTE_LENGTH } from "../pictures/picture-limits";
import { withNote } from "../pictures/with-note";
import { kindsOf, WORLDS } from "../worlds/worlds";
import {
  MAX_CHARACTER_NAME_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  MAX_OUTFIT_LENGTH,
} from "./character-limits";
import { sheetPrompt, withReferencePicture } from "./sheet-prompt";

describe("sheetPrompt", () => {
  const everyKind = BUILT_IN_WORLDS.flatMap((world) =>
    [null, ...kindsOf(WORLDS[world])].map((kind) => ({ kind, world })),
  );

  it.each(everyKind)("fits in Flow with a long text of $world, $kind", ({ kind, world }) => {
    const name = "n".repeat(MAX_CHARACTER_NAME_LENGTH);
    const described = { description: "d".repeat(MAX_DESCRIPTION_LENGTH), kind, name };
    const outfit = "o".repeat(MAX_OUTFIT_LENGTH);
    const note = "n".repeat(MAX_PICTURE_NOTE_LENGTH);
    const prompts = [
      withNote(sheetPrompt(WORLDS[world], described), note),
      withNote(withReferencePicture(sheetPrompt(WORLDS[world], described, outfit), 2), note),
    ];
    for (const prompt of prompts) {
      expect(prompt.length).toBeLessThanOrEqual(MAX_PROMPT_LENGTH);
    }
  });

  it("puts the outfit on the outfit sheet, and everything on one line", () => {
    const text = { description: "Tall.\nGray hair.", name: "Mina" };
    expect(sheetPrompt(WORLDS.real, text)).toContain("identity base sheet");
    expect(sheetPrompt(WORLDS.real, text, "A green\ncoat")).toContain("Outfit: A green coat.");
    expect(sheetPrompt(WORLDS.real, text, "A coat")).toContain("Tall. Gray hair.");
  });
});
