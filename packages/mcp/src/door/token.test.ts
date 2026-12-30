import { describe, expect, it } from "vitest";
import { bearer, createToken, isAuthorized, tokenSchema } from "./token";

const TOKEN = "a".repeat(64);

describe("a token", () => {
  it("is new every time and fits its schema", () => {
    const first = createToken();
    expect(tokenSchema.safeParse(first).success).toBe(true);
    expect(createToken()).not.toBe(first);
  });

  it.each([
    ["too short", "a".repeat(63)],
    ["in capitals", "A".repeat(64)],
  ])("is refused when it is %s", (_case, token) => {
    expect(tokenSchema.safeParse(token).success).toBe(false);
  });

  it.each([
    ["the right header", bearer(TOKEN), TOKEN, true],
    ["another token", bearer("b".repeat(64)), TOKEN, false],
    ["a bare token", TOKEN, TOKEN, false],
    ["no header", undefined, TOKEN, false],
    ["no saved token", bearer(TOKEN), undefined, false],
  ])("checks %s", (_case, header, token, expected) => {
    expect(isAuthorized(header, token)).toBe(expected);
  });
});
