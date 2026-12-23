import { describe, expect, it } from "vitest";
import { fullSizeUrl, pictureId } from "./picture-url";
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

describe("picture address", () => {
  it("is the same picture in every size", () => {
    const small = "https://flow.google.com/asb/a-B_1=s512-rw";
    expect(pictureId(small)).toBe(pictureId("https://flow.google.com/asb/a-B_1=s0"));
    expect(fullSizeUrl(small)).toBe("https://flow.google.com/asb/a-B_1=s0");
  });
});
