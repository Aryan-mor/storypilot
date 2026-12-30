import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createFakePictures, lastStartOf } from "./fake-picture-source";
import { WARNED } from "./picture-maker";

const ORDER = {
  references: [],
  request: { prompt: "A boat", shape: "9:16", size: "2k" },
} as const;

let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "storypilot-warning-"));
});

afterEach(() => rm(folder, { force: true, recursive: true }));

const fail = (isWarning: boolean) => {
  const fake = createFakePictures(folder);
  fake.pictures.start(ORDER);
  lastStartOf(fake).hooks.onFailed("No picture", isWarning);
  return fake.pictures;
};

describe("the warning of a site", () => {
  it("cannot be dismissed, and ends when the service no longer holds it", () => {
    const pictures = fail(true);
    pictures.clear();
    expect(pictures.start(ORDER)).toMatchObject({ ok: false });
    pictures.warningGone();
    expect(pictures.start(ORDER)).toEqual({ ok: true });
  });

  it("holds back Flow only, also after switching to another service and back", () => {
    const fake = createFakePictures(folder);
    const { pictures, source } = fake;
    pictures.start(ORDER);
    lastStartOf(fake).hooks.onFailed("Unusual activity", true);

    source.usesTabgate = false;
    expect(pictures.heldBack()).toBeUndefined();
    expect(pictures.start(ORDER)).toEqual({ ok: true });
    pictures.stop();
    expect(pictures.isWarned()).toBe(true);

    source.usesTabgate = true;
    expect(pictures.start(ORDER)).toEqual({ ok: false, problem: WARNED });
    expect(pictures.state()).toEqual({
      isWarning: true,
      problem: "Unusual activity",
      state: "failed",
    });
    expect(fake.starts).toHaveLength(2);
  });

  it("is not confused with another failure", () => {
    const pictures = fail(false);
    pictures.warningGone();
    expect(pictures.state()).toMatchObject({ state: "failed" });
    pictures.clear();
    expect(pictures.state()).toEqual({ state: "idle" });
  });

  it("that was saved stays until the service no longer holds it", () => {
    const { pictures } = createFakePictures(folder, "Unusual activity");
    pictures.clear();
    expect(pictures.state()).toMatchObject({ isWarning: true });
    pictures.warningGone();
    expect(pictures.state()).toEqual({ state: "idle" });
  });
});
