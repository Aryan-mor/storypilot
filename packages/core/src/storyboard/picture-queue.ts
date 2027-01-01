import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { findEpisode } from "@packages/db/episodes/query";
import {
  clearFlowWarning,
  clearQueue,
  readFlowWarning,
  readQueue,
  saveFlowWarning,
  writeQueue,
} from "@packages/db/storyboard/query";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { libraryPictureProject } from "../library/library-picture-project";
import { readPicture } from "../pictures/picture-files";
import { BUSY, WARNED, type PictureMaker, type PictureOutcome } from "../pictures/picture-maker";
import { withNote } from "../pictures/with-note";
import { toProblem, type Problem } from "../problem";
import { storyPictureProject } from "../stories/picture-project";
import { checkChildWords } from "../worlds/child-safety";
import {
  keepDrawing,
  listDrawable,
  mustFindItem,
  type DrawableItem,
  type StoryboardItemId,
  type StoryboardItemKind,
} from "./storyboard";

export type QueueState =
  | { episodeId: EpisodeId | null; isWarning: boolean; problem: string; state: "paused" }
  | { episodeId: EpisodeId; itemId: StoryboardItemId; state: "drawing"; title: string }
  | { state: "idle" };

/** What to draw. Without either, everything of the episode that is missing and ready. */
export interface DrawTarget {
  /** Draws this one again. */
  itemId?: StoryboardItemId | undefined;
  /** Draws what is missing of this kind only. */
  kind?: StoryboardItemKind | undefined;
  /** What to do differently. Only for `itemId`, and only this time. */
  note?: string | undefined;
}

export interface PictureQueue {
  /** Forgets why it paused. A pause for a warning stays. */
  clear: () => void;
  /** Ignores everything that still comes. For when the app closes. */
  close: () => void;
  draw: (episodeId: EpisodeId, target?: DrawTarget) => Promise<Problem | { ok: true }>;
  state: () => QueueState;
  stop: () => void;
  /** Flow no longer holds its warning, so a queue that paused for it may continue. */
  warningGone: () => void;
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
  episodeId: EpisodeId;
  /** Whether Flow already has the order. */
  isStarted: boolean;
  kind: StoryboardItemKind | undefined;
  /** The user asked for this one picture, so nothing follows it. */
  only: boolean;
}

const CLOSED =
  "StoryPilot closed while a picture was being drawn. It may still have been made, so look in Flow or at your service before you continue.";
const NOTHING = "Nothing can be drawn now. Approve what waits for you first.";

const blockerOf = ({ drawWaitingFor, waitingFor }: DrawableItem): string | null =>
  waitingFor ?? drawWaitingFor;

const isMissing = (item: DrawableItem): boolean =>
  item.drawing !== null && (item.picture === null || item.isOutdated) && blockerOf(item) === null;

const ofKind = (
  items: readonly DrawableItem[],
  kind: StoryboardItemKind | undefined,
): readonly DrawableItem[] => (kind ? items.filter((item) => item.kind === kind) : items);

/** The warning of the queue's own row, which is all that an earlier version saved. */
const pausedWarning = (db: Database): string | undefined => {
  const row = readQueue(db);
  return row?.isWarning ? (row.problem ?? undefined) : undefined;
};

/** The warning from Flow that still waits for the user, so Flow draws nothing. */
export const savedWarning = (db: Database): string | undefined =>
  readFlowWarning(db) ?? pausedWarning(db);

const savedState = (db: Database): QueueState => {
  const row = readQueue(db);
  if (!row?.problem) {
    return { state: "idle" };
  }
  const { episodeId, isWarning, problem } = row;
  return { episodeId, isWarning, problem, state: "paused" };
};

/** A row without a problem means that the app closed while it drew. */
const restore = (db: Database): QueueState => {
  const row = readQueue(db);
  if (row?.problem === null) {
    writeQueue(db, { ...row, problem: CLOSED });
  }
  const warning = pausedWarning(db);
  if (warning !== undefined) {
    saveFlowWarning(db, warning);
  }
  return savedState(db);
};

/**
 * Draws the pictures of an episode one after another. What is left is read from the saved episode,
 * so it survives a restart. It pauses at the first failure and never starts a picture again by
 * itself.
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

  const pause = (episodeId: EpisodeId, problem: string, isWarning = false): void => {
    run = undefined;
    // The episode can be deleted while Flow works.
    const kept = findEpisode(db, episodeId) ? episodeId : null;
    writeQueue(db, { episodeId: kept, isWarning, problem });
    if (isWarning) {
      saveFlowWarning(db, problem);
    }
    show({ episodeId: kept, isWarning, problem, state: "paused" });
  };

  const start = async (
    episodeId: EpisodeId,
    { drawing, id, title }: DrawableItem,
    { kind, note, only }: Pick<Run, "kind" | "only"> & Pick<DrawTarget, "note">,
  ): Promise<Problem | { ok: true }> => {
    const current: Run = { episodeId, isStarted: false, kind, only };
    run = current;
    writeQueue(db, { episodeId, isWarning: false, problem: null });
    show({ episodeId, itemId: id, state: "drawing", title });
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
      const prompt = withNote(drawing.prompt, note);
      if (drawing.kind !== "place" && drawing.hasChild) {
        checkChildWords(prompt);
      }
      const started = pictures.start({
        onEnd: (outcome) => {
          finish(current, outcome);
        },
        onSaved: (picture) => {
          mustFindEpisode(db, episodeId);
          keepDrawing(db, episodeId, drawing, picture);
        },
        references,
        request: { prompt, shape: "9:16", size: "2k" },
        target:
          drawing.kind === "place"
            ? libraryPictureProject(db)
            : storyPictureProject(db, mustFindEpisode(db, episodeId).storyId),
      });
      current.isStarted = started.ok;
      return started;
    } catch (error) {
      return toProblem(error);
    }
  };

  const drawNext = async ({ episodeId, kind }: Run): Promise<void> => {
    const next = ofKind(listDrawable(db, episodeId), kind).find(isMissing);
    if (!next) {
      rest();
      return;
    }
    const started = await start(episodeId, next, { kind, only: false });
    if (!started.ok) {
      // The user can have changed to Flow, whose warning still stands.
      const warning = pictures.heldBack();
      pause(episodeId, warning ?? started.problem, warning !== undefined);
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
        pause(current.episodeId, outcome.problem, outcome.isWarning);
        return;
      }
      case "stopped": {
        rest();
      }
    }
  };

  return {
    clear: () => {
      if (run || readQueue(db)?.isWarning) {
        return;
      }
      pictures.clear();
      rest();
    },
    close: () => {
      run = undefined;
    },
    draw: async (episodeId, { itemId, kind, note } = {}) => {
      if (run) {
        return { ok: false, problem: BUSY };
      }
      mustFindEpisode(db, episodeId);
      const warning = pictures.heldBack();
      if (warning !== undefined) {
        pause(episodeId, warning, true);
        return { ok: false, problem: WARNED };
      }
      const items = listDrawable(db, episodeId);
      const item = itemId ? mustFindItem(items, itemId) : ofKind(items, kind).find(isMissing);
      if (!item) {
        return { ok: false, problem: NOTHING };
      }
      const blocker = blockerOf(item);
      if (blocker) {
        return { ok: false, problem: blocker };
      }
      const only = itemId !== undefined;
      const started = await start(episodeId, item, {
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
    warningGone: () => {
      clearFlowWarning(db);
      if (!run && readQueue(db)?.isWarning) {
        rest();
      }
    },
  };
};
