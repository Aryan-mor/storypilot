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

/** Dismisses a paused queue while the picture maker shows a warning of Flow. */
const dismiss = (isQueueWarning: boolean) => {
  writeQueue(db, { episodeId: null, isWarning: isQueueWarning, problem: "Paused" });
  const clear = vi.fn();
  const pictures: PictureMaker = {
    clear,
    start: () => ({ ok: true }),
    state: () => ({ isWarning: true, problem: "Unusual activity", state: "failed" }),
    stop: () => undefined,
  };
  const queue = createPictureQueue({ db, folder: "", onChange: () => undefined, pictures });
  queue.clear();
  expect(queue.state()).toEqual({ state: "idle" });
  return clear;
};

describe("dismissing a paused queue", () => {
  it("leaves a warning that the queue did not pause for", () => {
    expect(dismiss(false)).not.toHaveBeenCalled();
  });

  it("continues after the warning that the queue paused for", () => {
    expect(dismiss(true)).toHaveBeenCalledOnce();
  });
});
