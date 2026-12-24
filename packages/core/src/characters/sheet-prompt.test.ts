import { describe, expect, it } from "vitest";
import { SHEET_KINDS } from "@packages/db/characters/sheet-kinds";
import { MAX_PROMPT_LENGTH } from "@packages/protocol/limits";
import {
  MAX_CHARACTER_NAME_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  MAX_OUTFIT_LENGTH,
} from "./character-limits";
import { sheetPrompt } from "./sheet-prompt";

describe("sheetPrompt", () => {
  it.each(SHEET_KINDS)("fits in Flow with the longest text (%s)", (kind) => {
    const prompt = sheetPrompt(kind, {
      description: "d".repeat(MAX_DESCRIPTION_LENGTH),
      name: "n".repeat(MAX_CHARACTER_NAME_LENGTH),
      outfit: "o".repeat(MAX_OUTFIT_LENGTH),
    });
    expect(prompt.length).toBeLessThanOrEqual(MAX_PROMPT_LENGTH);
  });

  it("keeps the outfit out of the identity sheet, and everything on one line", () => {
    const text = { description: "Tall.\nGray hair.", name: "Mina", outfit: "A green coat" };
    expect(sheetPrompt("identity", text)).not.toContain("green coat");
    expect(sheetPrompt("outfit", text)).toContain("Outfit: A green coat.");
    expect(sheetPrompt("outfit", text)).toContain("Tall. Gray hair.");
  });
});
