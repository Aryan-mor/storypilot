import { describe, expect, it } from "vitest";
import { MAX_PROMPT_LENGTH } from "./picture-limits";
import { pictureRequestSchema } from "./picture-request";

const request = (prompt: string) => ({ prompt, shape: "9:16", size: "2k" });

describe("a picture request", () => {
  it("trims the prompt", () => {
    expect(pictureRequestSchema.parse(request("  a cat  ")).prompt).toBe("a cat");
  });

  it.each([
    ["an empty prompt", " ", false],
    ["the longest prompt", "a".repeat(MAX_PROMPT_LENGTH), true],
    ["a prompt that is too long", "a".repeat(MAX_PROMPT_LENGTH + 1), false],
  ])("checks %s", (_case, prompt, isValid) => {
    expect(pictureRequestSchema.safeParse(request(prompt)).success).toBe(isValid);
  });
});
