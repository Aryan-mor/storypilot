import type { PictureStep } from "@packages/protocol/picture-options";
import { findAll, textOf, wait } from "../../page/dom";
import { PageProblem } from "../../page/page-problem";
import { findWarning } from "../../page/warnings";
import { pressGenerate, pressRetry } from "./press-button";
import { SELECTORS, TEXTS } from "./selectors";
import { findFailedTile, findNewPicture, visiblePictureIds } from "./tiles";

const POLL_MS = 500;
const MAX_FAILURES = 3;
const TOTAL_TIMEOUT_MS = 20 * 60 * 1000;
/** After this time the user is asked to look, but the picture is still accepted. */
const MAKING_TIMEOUT_MS = 3 * 60 * 1000;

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
  let failedTile: HTMLElement | undefined;
  return {
    /** What came since the last look. A retry in the same tile clears it first, so it counts again. */
    findNews: (): "failed" | HTMLImageElement | undefined => {
      const tile = findFailedTile();
      const isNews = tile !== undefined && tile !== failedTile;
      failedTile = tile;
      if (!isNews) {
        return findNewPicture(pictures);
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
      failedTile = findFailedTile();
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

/** Presses Flow's button itself, until the new picture is there. The user can still press it. */
export const waitForPicture = async (
  onStep: (step: PictureStep) => void,
  signal: AbortSignal,
): Promise<HTMLImageElement> => {
  const deadline = Date.now() + TOTAL_TIMEOUT_MS;
  const past = createPast();
  const listening = new AbortController();
  const progress: {
    failures: number;
    hasStarted: boolean;
    makingSince?: number;
    needsRetry: boolean;
  } = {
    failures: 0,
    hasStarted: false,
    needsRetry: false,
  };

  const start = (): void => {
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
    const notice = findAll(SELECTORS.notice).find(isWarning);
    if (notice) {
      throw toWarning(notice);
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

  /** Presses Retry itself after a failure, and asks the user only when that did not work. */
  const retryIfNeeded = async (): Promise<void> => {
    if (!progress.needsRetry) {
      return;
    }
    progress.needsRetry = false;
    onStep("making");
    // A plain script click may be ignored, so only a debugger click counts as pressed.
    if ((await pressRetry()) === "clicked") {
      progress.makingSince ??= Date.now();
      return;
    }
    if (progress.makingSince === undefined) {
      askAgain();
    }
  };

  listenForStart(start, AbortSignal.any([signal, listening.signal]));
  try {
    past.update();
    // A plain script click may be ignored, so only a debugger click counts as pressed.
    if ((await pressGenerate()) === "clicked") {
      start();
    } else if (!progress.hasStarted) {
      onStep("waitingForPress");
    }
    while (Date.now() < deadline) {
      signal.throwIfAborted();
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
