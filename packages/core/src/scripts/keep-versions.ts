import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { isQuestionEnding } from "@packages/db/scripts/endings";
import { findScript, type Script, type ScriptContent } from "@packages/db/scripts/query";
import {
  deleteScriptVersion,
  listScriptVersions,
  markVersionForReview,
  type ScriptVersion,
  type VersionLine,
} from "@packages/db/scripts/version-query";

const savedShots = ({ scenes }: Script) => scenes.flatMap(({ shots }) => shots);

const contentShots = ({ scenes }: ScriptContent) => scenes.flatMap(({ shots }) => shots);

const sameShape = (before: Script, after: ScriptContent): boolean => {
  const oldShots = savedShots(before);
  const newShots = contentShots(after);
  return (
    oldShots.length === newShots.length &&
    oldShots.every((shot, index) => shot.lines.length === newShots[index]?.lines.length)
  );
};

const remapLines = (before: Script, after: Script, version: ScriptVersion): VersionLine[] => {
  const oldShots = savedShots(before);
  const newShots = savedShots(after);
  return oldShots.flatMap((shot, shotIndex) => {
    const next = newShots[shotIndex];
    if (!next) {
      return [];
    }
    return shot.lines.flatMap((_line, position) => {
      const saved = version.lines.find(
        (candidate) => candidate.shotId === shot.id && candidate.position === position,
      );
      return saved ? [{ ...saved, shotId: next.id }] : [];
    });
  });
};

/** Snapshot of extra-language versions, taken before the source script is replaced. */
export const snapshotVersions = (db: Database, episodeId: EpisodeId) => ({
  script: findScript(db, episodeId),
  versions: listScriptVersions(db, episodeId),
});

/**
 * After a new source script: keep extra-language lines by position when the shape matches,
 * otherwise drop that language. A speaker change keeps the text and asks for a review.
 */
export const keepOrDropVersions = (
  db: Database,
  episodeId: EpisodeId,
  before: ReturnType<typeof snapshotVersions>,
  next: ScriptContent,
): void => {
  const { script, versions } = before;
  if (!script || versions.length === 0) {
    return;
  }
  const saved = findScript(db, episodeId);
  if (!saved) {
    return;
  }
  for (const version of versions) {
    if (!sameShape(script, next)) {
      deleteScriptVersion(db, episodeId, version.language);
      continue;
    }
    const voteKept =
      isQuestionEnding(next.ending ?? "question") && script.options.length === next.options.length;
    const teaserKept = (next.ending ?? "question") === "to_be_continued";
    markVersionForReview(db, episodeId, version.language, {
      hook: version.hook,
      lines: remapLines(script, saved, version),
      options: voteKept ? version.options : [],
      question: voteKept ? version.question : "",
      teaser: teaserKept ? version.teaser : "",
    });
  }
};
