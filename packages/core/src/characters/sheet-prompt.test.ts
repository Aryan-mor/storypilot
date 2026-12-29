import { describe, expect, it } from "vitest";
import { BUILT_IN_WORLDS } from "@packages/db/worlds/worlds";
import { MAX_PROMPT_LENGTH } from "@packages/protocol/limits";
import { kindsOf, WORLDS } from "../worlds/worlds";
import {
  MAX_CHARACTER_NAME_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  MAX_OUTFIT_LENGTH,
} from "./character-limits";
import { sheetPrompt } from "./sheet-prompt";

describe("sheetPrompt", () => {
  const everyKind = BUILT_IN_WORLDS.flatMap((world) =>
    [null, ...kindsOf(WORLDS[world])].map((kind) => ({ kind, world })),
  );

  it.each(everyKind)("fits in Flow with a long text of $world, $kind", ({ kind, world }) => {
    const name = "n".repeat(MAX_CHARACTER_NAME_LENGTH);
    const described = { description: "d".repeat(MAX_DESCRIPTION_LENGTH), kind, name };
    const dressed = { description: "d".repeat(300), kind, name };
    const prompts = [
      sheetPrompt(WORLDS[world], described),
      sheetPrompt(WORLDS[world], dressed, "o".repeat(MAX_OUTFIT_LENGTH)),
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
