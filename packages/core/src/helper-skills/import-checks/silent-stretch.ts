import { MAX_SILENT_SECONDS } from "./import-check-limits";
import type { ImportWarning } from "./import-warning";
import { sequenceAt, type Timeline } from "./timeline";

const seconds = (value: number): string => `${value.toFixed(1)} s`;

const warningFor = (timeline: Timeline, from: number, to: number): ImportWarning => {
  const first = sequenceAt(timeline, from);
  const last = sequenceAt(timeline, to - 0.001);
  const where = first === last ? first : `${first} to ${last}`;
  return {
    check: "silent-stretch",
    message: `No spoken line for ${seconds(to - from)} (${seconds(from)} to ${seconds(to)}, ${where}). Keep a silent stretch at ${String(MAX_SILENT_SECONDS)} seconds or less: add a line or cut it.`,
    sequenceId: first,
  };
};

/**
 * Runs of more than the limit between two spoken lines, and after the last one. The start of the
 * episode belongs to the check of the first line.
 */
export const checkSilentStretches = (timeline: Timeline): ImportWarning[] => {
  const warnings: ImportWarning[] = [];
  let spokenUntil: number | undefined;
  for (const line of timeline.lines) {
    if (spokenUntil !== undefined && line.startSec - spokenUntil > MAX_SILENT_SECONDS) {
      warnings.push(warningFor(timeline, spokenUntil, line.startSec));
    }
    spokenUntil = Math.max(spokenUntil ?? 0, line.endSec);
  }
  if (spokenUntil !== undefined && timeline.totalSec - spokenUntil > MAX_SILENT_SECONDS) {
    warnings.push(warningFor(timeline, spokenUntil, timeline.totalSec));
  }
  return warnings;
};
