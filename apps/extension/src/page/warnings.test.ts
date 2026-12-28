import { describe, expect, it } from "vitest";
import { findWarning } from "./warnings";

describe("warnings", () => {
  it.each([
    "We detected unusual activity on your account.",
    "You have reached your daily limit",
    "Quota exceeded. Try again later",
    "Too many requests",
  ])("stop the work: %s", (text) => {
    expect(findWarning(["Saved", text])).toBe(text);
  });

  it("leave normal messages alone", () => {
    expect(findWarning(["Generating", "Failed. You have not been charged.", ""])).toBeUndefined();
  });
});
