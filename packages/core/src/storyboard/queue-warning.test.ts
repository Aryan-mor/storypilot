import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import { writeQueue } from "@packages/db/storyboard/query";
import type { PictureMaker } from "../pictures/picture-maker";
import { createPictureQueue } from "./picture-queue";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");

let db: Database;

beforeEach(() => {
  db = openDatabase(":memory:", MIGRATIONS);
});

afterEach(() => {
  closeDatabase(db);
});

const paused = (isWarning: boolean) => {
  writeQueue(db, { episodeId: null, isWarning, problem: "Paused" });
  const clear = vi.fn();
  const pictures: PictureMaker = {
    clear,
    heldBack: () => undefined,
    isWarned: () => isWarning,
    start: () => ({ ok: true }),
    state: () => ({ state: "idle" }),
    stop: () => undefined,
    warningGone: () => undefined,
  };
  const queue = createPictureQueue({ db, folder: "", onChange: () => undefined, pictures });
  return { clear, queue };
};

describe("a paused queue", () => {
  it("cannot dismiss a warning, and continues when Flow no longer holds it", () => {
    const { clear, queue } = paused(true);
    queue.clear();
    expect(clear).not.toHaveBeenCalled();
    expect(queue.state()).toMatchObject({ isWarning: true, state: "paused" });
    queue.warningGone();
    expect(queue.state()).toEqual({ state: "idle" });
  });

  it("is dismissed after another failure, which a gone warning does not touch", () => {
    const { clear, queue } = paused(false);
    queue.warningGone();
    expect(queue.state()).toMatchObject({ state: "paused" });
    queue.clear();
    expect(clear).toHaveBeenCalledOnce();
    expect(queue.state()).toEqual({ state: "idle" });
  });
});
