import { describe, expect, it } from "vitest";
import { fullSizeUrl, pictureId } from "./picture-url";

describe("picture address", () => {
  it("is the same picture in every size", () => {
    const small = "https://flow.google.com/asb/a-B_1=s512-rw";
    expect(pictureId(small)).toBe(pictureId("https://flow.google.com/asb/a-B_1=s0"));
    expect(fullSizeUrl(small)).toBe("https://flow.google.com/asb/a-B_1=s0");
  });
});
