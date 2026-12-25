import { describe, expect, it } from "vitest";
import { referenceName } from "./reference-name";

const picture = (content: string) => ({
  bytes: new Uint8Array(new TextEncoder().encode(content)),
  mediaType: "image/png" as const,
});

describe("referenceName", () => {
  it("is the same for the same picture and differs for another", async () => {
    expect(await referenceName(picture("abc"))).toBe("storypilot-ba7816bf8f01cfea.png");
    expect(await referenceName(picture("abd"))).not.toBe(await referenceName(picture("abc")));
  });
});
