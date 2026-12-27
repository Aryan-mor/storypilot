import { describe, expect, it } from "vitest";
import { fullSizeUrl, pictureId } from "./picture-url";

describe("picture address", () => {
  it("is the same picture in every size", () => {
    const small = "https://flow.google.com/asb/a-B_1=s512-rw";
    expect(pictureId(small)).toBe(pictureId("https://flow.google.com/asb/a-B_1=s0"));
    expect(fullSizeUrl(small)).toBe("https://flow.google.com/asb/a-B_1=s0");
  });

  it("keeps the account that the address names", () => {
    const small = "https://flow.google.com/asb/a-B_1=s512-rw?authuser=mina%40example.com";
    expect(pictureId(small)).toBe("https://flow.google.com/asb/a-B_1?authuser=mina%40example.com");
    expect(fullSizeUrl(small)).toBe(
      "https://flow.google.com/asb/a-B_1=s0?authuser=mina%40example.com",
    );
  });

  it("asks for the full size also when the address has no options", () => {
    expect(fullSizeUrl("https://flow.google.com/asb/a")).toBe("https://flow.google.com/asb/a=s0");
  });
});
