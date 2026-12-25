import type { Database } from "@packages/db/database";
import { findStory } from "@packages/db/stories/query";
import type { StoryId } from "@packages/db/stories/story-id";
import { clearQueue, readQueue, saveStoryPicture, writeQueue } from "@packages/db/storyboard/query";
import { readPicture } from "../pictures/picture-files";
import type { PictureMaker, PictureOutcome } from "../pictures/picture-maker";
import { withNote } from "../pictures/with-note";
import { toProblem, type Problem } from "../problem";
import { storyFlowTarget } from "../stories/flow-target";
import { mustFindStory } from "../stories/must-find-story";
import {
  listDrawable,
  mustFindItem,
  type DrawableItem,
  type StoryboardItemId,
  type StoryboardItemKind,
} from "./storyboard";

export type QueueState =
  | { isWarning: boolean; problem: string; state: "paused"; storyId: StoryId | null }
  | { itemId: StoryboardItemId; state: "drawing"; storyId: StoryId; title: string }
  | { state: "idle" };

/** What to draw. Without either, everything of the story that is missing and ready. */
export interface DrawTarget {
  /** Draws this one again. */
  itemId?: StoryboardItemId | undefined;
  /** Draws what is missing of this kind only. */
  kind?: StoryboardItemKind | undefined;
  /** What to do differently. Only for `itemId`, and only this time. */
  note?: string | undefined;
}

export interface PictureQueue {
  /** Forgets why it paused, also a warning from Flow. */
  clear: () => void;
  /** Ignores everything that still comes. For when the app closes. */
  close: () => void;
  draw: (storyId: StoryId, target?: DrawTarget) => Promise<Problem | { ok: true }>;
  state: () => QueueState;
  stop: () => void;
}

interface PictureQueueOptions {
  db: Database;
  /** Where the pictures are saved. */
  folder: string;
  onChange: (state: QueueState) => void;
  pictures: PictureMaker;
}

/** What is being drawn now. */
interface Run {
  /** Whether Flow already has the order. */
  isStarted: boolean;
  kind: StoryboardItemKind | undefined;
  /** The user asked for this one picture, so nothing follows it. */
  only: boolean;
  storyId: StoryId;
}

const CLOSED =
  "StoryPilot closed while a picture was being drawn. Look in Flow before you continue, because the picture may be there.";
const BUSY = "StoryPilot is already drawing pictures. Wait, or stop it.";
const WARNED = "Flow showed a warning. Look at it in Flow first, then continue here.";
const NOTHING = "Nothing can be drawn now. Approve what waits for you first.";

const isMissing = ({ picture, waitingFor }: DrawableItem): boolean =>
  picture === null && waitingFor === null;

const ofKind = (
  items: readonly DrawableItem[],
  kind: StoryboardItemKind | undefined,
): readonly DrawableItem[] => (kind ? items.filter((item) => item.kind === kind) : items);

/** The warning from Flow that still waits for the user, so no other picture starts either. */
export const savedWarning = (db: Database): string | undefined => {
  const row = readQueue(db);
  return row?.isWarning ? (row.problem ?? undefined) : undefined;
};

const savedState = (db: Database): QueueState => {
  const row = readQueue(db);
  if (!row?.problem) {
    return { state: "idle" };
  }
  const { isWarning, problem, storyId } = row;
  return { isWarning, problem, state: "paused", storyId };
};

/** A row without a problem means that the app closed while it drew. */
const restore = (db: Database): QueueState => {
  const row = readQueue(db);
  if (row?.problem === null) {
    writeQueue(db, { ...row, problem: CLOSED });
  }
  return savedState(db);
};

/**
 * Draws the pictures of a story one after another. What is left is read from the saved story, so it
 * survives a restart. It pauses at the first failure and never starts a picture again by itself.
 */
export const createPictureQueue = ({
  db,
  folder,
  onChange,
  pictures,
}: PictureQueueOptions): PictureQueue => {
  let state = restore(db);
  let run: Run | undefined;

  const show = (next: QueueState): void => {
    state = next;
    onChange(next);
  };

  const rest = (): void => {
    run = undefined;
    clearQueue(db);
    show({ state: "idle" });
  };

  const pause = (storyId: StoryId, problem: string, isWarning = false): void => {
    run = undefined;
    // The story can be deleted while Flow works.
    const kept = findStory(db, storyId) ? storyId : null;
    writeQueue(db, { isWarning, problem, storyId: kept });
    show({ isWarning, problem, state: "paused", storyId: kept });
  };

  const start = async (
    storyId: StoryId,
    { drawing, id, title }: DrawableItem,
    { kind, note, only }: Pick<Run, "kind" | "only"> & Pick<DrawTarget, "note">,
  ): Promise<Problem | { ok: true }> => {
    const current: Run = { isStarted: false, kind, only, storyId };
    run = current;
    writeQueue(db, { isWarning: false, problem: null, storyId });
    show({ itemId: id, state: "drawing", storyId, title });
    try {
      if (!drawing) {
        throw new Error(NOTHING);
      }
      const references = await Promise.all(
        drawing.references.map((picture) => readPicture(folder, picture)),
      );
      // The user can have stopped while the files were read.
      if (run !== current) {
        return { ok: true };
      }
      const started = pictures.start({
        onEnd: (outcome) => {
          finish(current, outcome);
        },
        onSaved: (picture) => {
          mustFindStory(db, storyId);
          saveStoryPicture(db, storyId, drawing.key, picture);
        },
        references,
        request: { prompt: withNote(drawing.prompt, note), shape: "9:16", size: "2k" },
        target: storyFlowTarget(db, storyId),
      });
      current.isStarted = started.ok;
      return started;
    } catch (error) {
      return toProblem(error);
    }
  };

  const drawNext = async ({ kind, storyId }: Run): Promise<void> => {
    const next = ofKind(listDrawable(db, storyId), kind).find(isMissing);
    if (!next) {
      rest();
      return;
    }
    const started = await start(storyId, next, { kind, only: false });
    if (!started.ok) {
      pause(storyId, started.problem);
    }
  };

  const finish = (current: Run, outcome: PictureOutcome): void => {
    if (run !== current) {
      return;
    }
    switch (outcome.state) {
      case "done": {
        if (current.only) {
          rest();
        } else {
          void drawNext(current);
        }
        return;
      }
      case "failed": {
        pause(current.storyId, outcome.problem, outcome.isWarning);
        return;
      }
      case "stopped": {
        rest();
      }
    }
  };

  return {
    clear: () => {
      if (!run) {
        pictures.clear();
        rest();
      }
    },
    close: () => {
      run = undefined;
    },
    draw: async (storyId, { itemId, kind, note } = {}) => {
      if (run) {
        return { ok: false, problem: BUSY };
      }
      if (readQueue(db)?.isWarning) {
        return { ok: false, problem: WARNED };
      }
      mustFindStory(db, storyId);
      const items = listDrawable(db, storyId);
      const item = itemId ? mustFindItem(items, itemId) : ofKind(items, kind).find(isMissing);
      if (!item) {
        return { ok: false, problem: NOTHING };
      }
      if (item.waitingFor) {
        return { ok: false, problem: item.waitingFor };
      }
      const only = itemId !== undefined;
      const started = await start(storyId, item, {
        kind,
        note: only ? note : undefined,
        only,
      });
      if (!started.ok) {
        // Nothing was drawn, so there is nothing to continue.
        rest();
      }
      return started;
    },
    state: () => state,
    stop: () => {
      if (!run) {
        return;
      }
      const { isStarted } = run;
      rest();
      if (isStarted) {
        pictures.stop();
      }
    },
  };
};
