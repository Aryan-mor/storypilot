import { describe, expect, it } from "vitest";
import { WORLD_IDS } from "@packages/db/worlds/worlds";
import { MAX_PROMPT_LENGTH } from "@packages/protocol/limits";
import { kindsOf } from "../worlds/worlds";
import {
  MAX_CHARACTER_NAME_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  MAX_OUTFIT_LENGTH,
} from "./character-limits";
import { sheetPrompt } from "./sheet-prompt";

describe("sheetPrompt", () => {
  const everyKind = WORLD_IDS.flatMap((world) =>
    [null, ...kindsOf(world)].map((kind) => ({ kind, world })),
  );

  it.each(everyKind)("fits in Flow with the longest text of $world, $kind", ({ kind, world }) => {
    const character = {
      description: "d".repeat(MAX_DESCRIPTION_LENGTH),
      kind,
      name: "n".repeat(MAX_CHARACTER_NAME_LENGTH),
      world,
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
