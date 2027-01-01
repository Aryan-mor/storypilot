import { describe, expect, it } from "vitest";
import { DIP_SECONDS, dipsOf, fadeInFilter, fadeOutFilter } from "./dip";

describe("dips to black", () => {
  it("fades out over the last moments of the piece, and in over the first", () => {
    expect(fadeOutFilter(96, 24)).toBe("fade=t=out:st=3.7000:d=0.3000");
    expect(fadeInFilter(96, 24)).toBe("fade=t=in:st=0:d=0.3000");
    expect(DIP_SECONDS).toBe(0.3);
  });

  it("never takes more than half of a very short piece", () => {
    expect(fadeOutFilter(6, 24)).toBe("fade=t=out:st=0.1250:d=0.1250");
    expect(fadeInFilter(6, 24)).toBe("fade=t=in:st=0:d=0.1250");
  });

  it("fades the shot before a break out and the shot after it in", () => {
    const { fadesIn, fadesOut } = dipsOf([false, false, true, false, true]);
    expect([...fadesOut]).toEqual([1, 3]);
    expect([...fadesIn]).toEqual([2, 4]);
  });

  it("ignores a break before the first shot", () => {
    const { fadesIn, fadesOut } = dipsOf([true, false]);
    expect(fadesIn.size).toBe(0);
    expect(fadesOut.size).toBe(0);
  });
});
