import { describe, expect, it } from "vitest";
import { sheetPrompt } from "../characters/sheet-prompt";
import { changedPlacePrompt, placePrompt } from "../places/place-prompt";
import { shotPrompt } from "../storyboard/prompts";
import { WORLDS } from "./worlds";

const DESCRIPTION = "A tall person, 40, with gray hair.";
const PLACE = { description: "A wooden hall.", name: "hall" };

const prompts = (world: "anime" | "webtoon", kind: "woman" | "demon"): string[] => {
  const person = { description: DESCRIPTION, kind, name: "Mina" };
  const words = WORLDS[world];
  return [
    sheetPrompt(words, person),
    sheetPrompt(words, person, "A green coat"),
    placePrompt(words, PLACE),
    changedPlacePrompt(words, PLACE),
    shotPrompt({
      names: ["Mina"],
      picture: "A wide shot from the door.",
      place: PLACE.name,
      time: "early morning",
      world: words,
    }),
  ];
};

const DRAWN = [
  ["anime", "woman"],
  ["anime", "demon"],
  ["webtoon", "woman"],
] as const;

describe("prompts of the drawn worlds", () => {
  it.each(DRAWN)("ask for a drawing in the %s world, %s", (world, kind) => {
    const all = prompts(world, kind);
    for (const prompt of all) {
      expect(prompt).not.toMatch(/35mm|photorealistic|real person|photograph them/i);
    }
    expect(all).toMatchSnapshot();
  });

  it("show bare feet of a demon only on the identity sheet", () => {
    const [identity, outfit] = prompts("anime", "demon");
    expect(identity).toContain("Bare clawed feet.");
    expect(outfit).not.toContain("Bare clawed feet.");
  });
});
