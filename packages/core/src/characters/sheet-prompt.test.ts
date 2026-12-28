import { describe, expect, it } from "vitest";
import { MAX_PROMPT_LENGTH } from "@packages/protocol/limits";
import {
  MAX_CHARACTER_NAME_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  MAX_OUTFIT_LENGTH,
} from "./character-limits";
import { sheetPrompt } from "./sheet-prompt";

describe("sheetPrompt", () => {
  it("fits in Flow with the longest text", () => {
    const character = {
      description: "d".repeat(MAX_DESCRIPTION_LENGTH),
      name: "n".repeat(MAX_CHARACTER_NAME_LENGTH),
      world: "real" as const,
    };
    for (const outfit of [undefined, "o".repeat(MAX_OUTFIT_LENGTH)]) {
      expect(sheetPrompt(character, outfit).length).toBeLessThanOrEqual(MAX_PROMPT_LENGTH);
    }
  });

  it("puts the outfit on the outfit sheet, and everything on one line", () => {
    const text = { description: "Tall.\nGray hair.", name: "Mina", world: "real" as const };
    expect(sheetPrompt(text)).toContain("identity base sheet");
    expect(sheetPrompt(text, "A green\ncoat")).toContain("Outfit: A green coat.");
    expect(sheetPrompt(text, "A coat")).toContain("Tall. Gray hair.");
  });
});
