import type { Database } from "@packages/db/database";
import type { StoryId } from "@packages/db/stories/story-id";
import { isCtaSequence, type SequenceScript } from "../../scripts/sequence-import";
import { enabledSkills } from "../skill-library";
import type { ImportCheckId } from "./check-ids";
import { checkDialogueCoverage } from "./dialogue-coverage";
import { checkFirstLine } from "./first-line-timing";
import type { ImportWarning } from "./import-warning";
import { checkSilentStretches } from "./silent-stretch";
import { buildTimeline } from "./timeline";
import { checkWardrobeConflicts } from "./wardrobe-conflicts";

/** The checks that the built-in skills which are on for the story ask for. */
const checksOn = (db: Database, storyId: StoryId): ReadonlySet<ImportCheckId> =>
  new Set(enabledSkills(db, storyId).flatMap(({ checks }) => checks));

/**
 * Looks for what the built-in skills warn about in a sequence script. It never refuses a script:
 * the warnings are for the person or the agent to read. The closing sequence is not checked.
 */
export const runImportChecks = (
  db: Database,
  storyId: StoryId,
  script: SequenceScript,
): ImportWarning[] => {
  const on = checksOn(db, storyId);
  const body = script.sequences.filter((sequence) => !isCtaSequence(sequence));
  const timeline = buildTimeline(body);
  return [
    ...(on.has("first-line-timing") ? checkFirstLine(timeline) : []),
    ...(on.has("silent-stretch") ? checkSilentStretches(timeline) : []),
    ...(on.has("dialogue-coverage") ? checkDialogueCoverage(body) : []),
    ...(on.has("wardrobe-conflict") ? checkWardrobeConflicts(script, body) : []),
  ];
};
