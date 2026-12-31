import { DIALOGUE_WINDOW_SECONDS, MAX_FIRST_LINE_SECONDS } from "./import-check-limits";
import type { ImportWarning } from "./import-warning";
import type { Timeline } from "./timeline";

const hookWarning = (sequenceId: string, message: string): ImportWarning => ({
  check: "first-line-timing",
  message,
  sequenceId,
});

/** Only the timing of the hook can be checked: the first line, and dialogue in the first seconds. */
export const checkFirstLine = (timeline: Timeline): ImportWarning[] => {
  const first = timeline.lines[0];
  const firstSequence = timeline.sequences[0]?.sequenceId ?? "";
  if (!first) {
    return [
      hookWarning(
        firstSequence,
        "The episode has no spoken line. A hook needs a first line within 3 seconds.",
      ),
    ];
  }
  const warnings: ImportWarning[] = [];
  if (first.startSec > MAX_FIRST_LINE_SECONDS) {
    warnings.push(
      hookWarning(
        first.sequenceId,
        `The first spoken line starts at ${first.startSec.toFixed(1)} s. A hook starts within ${String(MAX_FIRST_LINE_SECONDS)} seconds.`,
      ),
    );
  }
  const hasDialogue = timeline.lines.some(
    ({ isNarrator, startSec }) => !isNarrator && startSec < DIALOGUE_WINDOW_SECONDS,
  );
  if (!hasDialogue) {
    warnings.push(
      hookWarning(
        firstSequence,
        `No character speaks in the first ${String(DIALOGUE_WINDOW_SECONDS)} seconds. Open with dialogue, not narration or silence.`,
      ),
    );
  }
  return warnings;
};
