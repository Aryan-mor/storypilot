import { describe, expect, it } from "vitest";
import { collectFiles, splitFile, toFileInfo, type PictureFile } from "./files";
import { FILE_PART_BYTES, MAX_MESSAGE_BYTES, MAX_PART_LENGTH } from "./limits";

const file = (length: number): PictureFile => ({
  bytes: Uint8Array.from({ length }, (_value, index) => index % 251),
  mediaType: "image/png",
});

describe("files", () => {
  it("arrive unchanged and in order", () => {
    const sent = [file(FILE_PART_BYTES * 2 + 1), file(FILE_PART_BYTES), file(5)];
    const collector = collectFiles(sent.map(toFileInfo));
    const parts = sent.flatMap(splitFile);
    expect(parts).toHaveLength(5);
    for (const part of parts) {
      expect(collector.files()).toBeUndefined();
      collector.add(part);
    }
    expect(collector.files()).toEqual(sent);
  });

  it("have parts that fit in one message", () => {
    const [part = ""] = splitFile(file(FILE_PART_BYTES));
    expect(part).toHaveLength(MAX_PART_LENGTH);
    expect(MAX_PART_LENGTH).toBeLessThan(MAX_MESSAGE_BYTES);
  });

  it("may not be longer than announced", () => {
    const collector = collectFiles([{ bytes: 4, mediaType: "image/png" }]);
    expect(() => {
      collector.add(btoa("12345"));
    }).toThrow("longer than announced");
  });
});
