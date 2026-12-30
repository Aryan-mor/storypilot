import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PictureRequest } from "@packages/pictures/picture-request";
import {
  createFakePictures,
  fileInfo,
  lastStartOf,
  PICTURE,
  type FakePictures,
} from "./fake-picture-source";
import type { PictureMaker } from "./picture-maker";

const REQUEST: PictureRequest = { prompt: "A red boat", shape: "9:16", size: "2k" };

let folder: string;
let fake: FakePictures;
let maker: PictureMaker;

const start = () => {
  expect(maker.start({ references: [], request: REQUEST })).toEqual({ ok: true });
  return lastStartOf(fake);
};

const waitUntilDone = () =>
  vi.waitFor(() => {
    expect(maker.state().state).toBe("done");
  });

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "storypilot-pictures-"));
  fake = createFakePictures(folder);
  maker = fake.pictures;
});

afterEach(() => rm(folder, { force: true, recursive: true }));

describe("picture maker", () => {
  it("passes on the references and saves the picture that comes back", async () => {
    maker.start({ references: [PICTURE], request: REQUEST });
    const { hooks, references } = lastStartOf(fake);
    expect(references).toEqual([fileInfo(PICTURE)]);
    hooks.onStep("waitingForPress");
    expect(maker.state()).toEqual({ state: "working", step: "waitingForPress" });
    hooks.onFile(PICTURE);
    await waitUntilDone();
    const state = maker.state();
    expect(state.state === "done" && new Uint8Array(await readFile(state.path))).toEqual(
      PICTURE.bytes,
    );
  });

  it("makes one picture at a time", () => {
    start();
    expect(maker.start({ references: [], request: REQUEST })).toMatchObject({ ok: false });
  });

  it("starts nothing after a warning until the service no longer holds it", () => {
    start().hooks.onFailed("Unusual activity", true);
    expect(maker.start({ references: [], request: REQUEST })).toMatchObject({ ok: false });
    maker.clear();
    expect(maker.start({ references: [], request: REQUEST })).toMatchObject({ ok: false });
    maker.warningGone();
    start();
  });

  it("starts nothing again by itself after a failure", () => {
    start().hooks.onFailed("Lost");
    expect(maker.state()).toMatchObject({ isWarning: false, state: "failed" });
    expect(fake.starts).toHaveLength(1);
  });

  it("ignores what still comes after the user stopped", () => {
    const started = start();
    maker.stop();
    expect(started.isStopped).toBe(true);
    started.hooks.onFile(PICTURE);
    expect(maker.state()).toEqual({ state: "idle" });
  });

  it("lets the next picture start as soon as one ended", async () => {
    const next = vi.fn(() => maker.start({ references: [], request: REQUEST }));
    maker.start({ onEnd: next, references: [], request: REQUEST });
    lastStartOf(fake).hooks.onFile(PICTURE);
    await vi.waitFor(() => {
      expect(next).toHaveReturnedWith({ ok: true });
    });
    maker.stop();
    maker.start({ onEnd: next, references: [], request: REQUEST });
    lastStartOf(fake).hooks.onFailed("No");
    expect(next).toHaveNthReturnedWith(2, { ok: true });
  });

  it("saves nothing for the user who stopped while it was saving", async () => {
    const onSaved = vi.fn();
    const onEnd = vi.fn();
    maker.start({ onEnd, onSaved, references: [], request: REQUEST });
    lastStartOf(fake).hooks.onFile(PICTURE);
    maker.stop();
    // The picture saved next proves that the disk had its turn.
    start().hooks.onFile(PICTURE);
    await waitUntilDone();
    expect(onSaved).not.toHaveBeenCalled();
    expect(onEnd).toHaveBeenCalledExactlyOnceWith({ state: "stopped" });
  });

  it("says why the source cannot start", () => {
    fake.refusal = { ok: false, problem: "Not connected." };
    expect(maker.start({ references: [], request: REQUEST })).toEqual(fake.refusal);
    expect(maker.state()).toEqual({ state: "idle" });
  });
});
