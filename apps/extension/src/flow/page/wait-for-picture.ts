import type { PictureStep } from "@packages/protocol/picture-options";
import { isTrueSoon, pause, textOf, wait } from "../../page/dom";
import { readNoticeWarning } from "../../page/notice-warning";
import { PageProblem } from "../../page/page-problem";
import { findWarning } from "../../page/warnings";
import { leavePictureView } from "./picture-view";
import { pressGenerate, pressRetry, type PressResult } from "./press-button";
import { SELECTORS, TEXTS } from "./selectors";
import {
  findFailedTile,
  findNewPicture,
  referencePictureIds,
  scrollToNewest,
  visiblePictureIds,
} from "./tiles";

const POLL_MS = 500;
const MAX_FAILURES = 3;
const TOTAL_TIMEOUT_MS = 20 * 60 * 1000;
/** After this time the user is asked to look, but the picture is still accepted. */
const MAKING_TIMEOUT_MS = 3 * 60 * 1000;
const CLICK_SEEN_MS = 1000;
const PRESSES = 2;

const isStartButton = (target: EventTarget | null): boolean => {
  const button = target instanceof Element ? target.closest("button") : null;
  return (
    button !== null &&
    (button.matches(SELECTORS.generate) ||
      TEXTS.retry.test(`${button.ariaLabel ?? ""} ${button.textContent}`))
  );
};

const isPromptSent = ({ isTrusted, key, shiftKey, target }: KeyboardEvent): boolean =>
  isTrusted &&
  key === "Enter" &&
  !shiftKey &&
  target instanceof Element &&
  target.closest(SELECTORS.promptBox) !== null;

const isWarning = (element: Element): boolean => findWarning([textOf(element)]) !== undefined;

const toWarning = (element: Element): PageProblem =>
  new PageProblem(`Flow says: ${textOf(element).slice(0, 300)}`, true);

/** Everything that was there before the picture was started, so it is never taken for news. */
const createPast = () => {
  const pictures = new Set<string>();
  const references = new Set<string>();
  let failedTile: HTMLElement | undefined;
  return {
    /** What came since the last look. A retry in the same tile clears it first, so it counts again. */
    findNews: (): "failed" | HTMLImageElement | undefined => {
      const tile = findFailedTile(references);
      const isNews = tile !== undefined && tile !== failedTile;
      failedTile = tile;
      if (!isNews) {
        return findNewPicture(pictures, references);
      }
      if (isWarning(tile)) {
        throw toWarning(tile);
      }
      return "failed";
    },
    /** The project's older tiles load late, so this runs until the moment of the start. */
    update: (): void => {
      for (const id of visiblePictureIds()) {
        pictures.add(id);
      }
      for (const id of referencePictureIds()) {
        references.add(id);
      }
      failedTile = findFailedTile(references);
    },
  };
};

/**
 * Calls back each time a picture is started, with the mouse or with the keyboard. The extension's
 * own debugger click counts as trusted too, so it is noticed the same way as the user's press.
 */
const listenForStart = (onStart: () => void, signal: AbortSignal): void => {
  const options = { capture: true, signal };
  document.addEventListener(
    "click",
    ({ isTrusted, target }) => {
      if (isTrusted && isStartButton(target)) {
        onStart();
      }
    },
    options,
  );
  document.addEventListener(
    "keydown",
    (event) => {
      if (isPromptSent(event)) {
        onStart();
      }
    },
    options,
  );
};

interface Press {
  /** How many clicks on the button the page saw so far. */
  countStarts: () => number;
  press: () => Promise<PressResult>;
  /** Makes the button reachable again when the click before opened a picture. */
  returnToProject: () => Promise<void>;
  signal: AbortSignal;
}

/**
 * The debugger reports success also when its click missed, so only a click that the page saw counts.
 * After a miss the button is pressed once more, which cannot start a picture twice.
 */
const pressUntilSeen = async ({
  countStarts,
  press,
  returnToProject,
  signal,
}: Press): Promise<boolean> => {
  const before = countStarts();
  const isSeen = (): boolean => countStarts() > before;
  for (let attempt = 0; attempt < PRESSES && !isSeen(); attempt += 1) {
    await returnToProject();
    // A plain script click may be ignored, so only a debugger click is waited for.
    if ((await press()) !== "clicked") {
      break;
    }
    await isTrueSoon(isSeen, CLICK_SEEN_MS, signal);
  }
  return isSeen();
};

interface Waiting {
  /** Throws when the prompt box no longer holds what was put there. */
  checkPrompt: () => Promise<void>;
  onStep: (step: PictureStep) => void;
  signal: AbortSignal;
}

/** Presses Flow's button itself, until the new picture is there. The user can still press it. */
export const waitForPicture = async ({
  checkPrompt,
  onStep,
  signal,
}: Waiting): Promise<HTMLImageElement> => {
  const deadline = Date.now() + TOTAL_TIMEOUT_MS;
  const past = createPast();
  const listening = new AbortController();
  const progress: {
    failures: number;
    hasStarted: boolean;
    makingSince?: number;
    needsRetry: boolean;
    starts: number;
  } = {
    failures: 0,
    hasStarted: false,
    needsRetry: false,
    starts: 0,
  };
  const countStarts = (): number => progress.starts;

  const start = (): void => {
    progress.starts += 1;
    if (!progress.hasStarted) {
      past.update();
    }
    progress.hasStarted = true;
    progress.needsRetry = false;
    progress.makingSince = Date.now();
    onStep("making");
  };

  const askAgain = (): void => {
    delete progress.makingSince;
    onStep("waitingForRetry");
  };

  const countFailure = (): void => {
    progress.failures += 1;
    if (progress.failures === MAX_FAILURES) {
      throw new PageProblem(`Flow could not make this picture in ${MAX_FAILURES} tries.`);
    }
    delete progress.makingSince;
    progress.needsRetry = true;
  };

  const look = (): HTMLImageElement | undefined => {
    const warning = readNoticeWarning("Flow", SELECTORS.notice);
    if (warning) {
      throw warning;
    }
    if (!progress.hasStarted) {
      past.update();
      return undefined;
    }
    const news = past.findNews();
    if (news === "failed") {
      countFailure();
      return undefined;
    }
    if (!news && Date.now() - (progress.makingSince ?? Date.now()) > MAKING_TIMEOUT_MS) {
      askAgain();
    }
    return news;
  };

  /** A click that missed Flow's button can open a picture, where nothing can be seen or pressed. */
  const returnToProject = async (): Promise<void> => {
    if (!(await leavePictureView(signal))) {
      return;
    }
    scrollToNewest();
    // Before the start, a press must not make a picture from other words or pictures.
    if (!progress.hasStarted) {
      await checkPrompt();
    }
  };

  /** Presses Retry itself after a failure, and asks the user only when that did not work. */
  const retryIfNeeded = async (): Promise<void> => {
    if (!progress.needsRetry) {
      return;
    }
    progress.needsRetry = false;
    const before = countStarts();
    await pause(signal);
    // The user pressed Retry during the pause, so a second press would start another picture.
    if (countStarts() > before) {
      return;
    }
    onStep("making");
    const isPressed = await pressUntilSeen({
      countStarts,
      press: pressRetry,
      returnToProject,
      signal,
    });
    if (!isPressed && progress.makingSince === undefined) {
      askAgain();
    }
  };

  listenForStart(start, AbortSignal.any([signal, listening.signal]));
  try {
    past.update();
    const press = { countStarts, press: pressGenerate, returnToProject, signal };
    if (!(await pressUntilSeen(press))) {
      await returnToProject();
      onStep("waitingForPress");
    }
    while (Date.now() < deadline) {
      signal.throwIfAborted();
      await returnToProject();
      const picture = look();
      if (picture) {
        return picture;
      }
      await retryIfNeeded();
      await wait(POLL_MS);
    }
  } finally {
    listening.abort();
  }
  throw new PageProblem("No picture came for 20 minutes, so StoryPilot stopped waiting.");
};
