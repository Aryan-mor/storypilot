import { and, asc, eq } from "drizzle-orm";
import type { Database } from "../database";
import type { EpisodeId } from "../episodes/episode-id";
import type { Language } from "../episodes/languages";
import type { ShotId } from "./script-id";
import { scriptVersionLines, scriptVersions } from "./table";

export interface VersionLine {
  position: number;
  shotId: ShotId;
  style: string;
  text: string;
}

export interface ScriptVersion {
  approvedAt: Date | null;
  hook: string;
  language: Language;
  lines: readonly VersionLine[];
  needsReview: boolean;
  options: readonly string[];
  question: string;
  teaser: string;
}

export interface VersionContent {
  hook: string;
  lines: readonly VersionLine[];
  options: readonly string[];
  question: string;
  teaser?: string;
}

export const findScriptVersion = (
  db: Database,
  episodeId: EpisodeId,
  language: Language,
): ScriptVersion | undefined => {
  const row = db
    .select()
    .from(scriptVersions)
    .where(and(eq(scriptVersions.episodeId, episodeId), eq(scriptVersions.language, language)))
    .get();
  if (!row) {
    return undefined;
  }
  const lines = db
    .select()
    .from(scriptVersionLines)
    .where(
      and(eq(scriptVersionLines.episodeId, episodeId), eq(scriptVersionLines.language, language)),
    )
    .orderBy(asc(scriptVersionLines.shotId), asc(scriptVersionLines.position))
    .all()
    .map(({ position, shotId, style, text }) => ({ position, shotId, style, text }));
  return { ...row, lines };
};

export const listScriptVersions = (db: Database, episodeId: EpisodeId): ScriptVersion[] =>
  db
    .select()
    .from(scriptVersions)
    .where(eq(scriptVersions.episodeId, episodeId))
    .all()
    .flatMap(({ language }) => {
      const version = findScriptVersion(db, episodeId, language);
      return version ? [version] : [];
    });

/** Replaces the extra-language lines. The new version is not approved yet. */
export const saveScriptVersion = (
  db: Database,
  episodeId: EpisodeId,
  language: Language,
  content: VersionContent,
): void => {
  db.transaction((tx) => {
    tx.delete(scriptVersionLines)
      .where(
        and(eq(scriptVersionLines.episodeId, episodeId), eq(scriptVersionLines.language, language)),
      )
      .run();
    tx.insert(scriptVersions)
      .values({
        approvedAt: null,
        episodeId,
        hook: content.hook,
        language,
        needsReview: false,
        options: [...content.options],
        question: content.question,
        teaser: content.teaser ?? "",
      })
      .onConflictDoUpdate({
        set: {
          approvedAt: null,
          hook: content.hook,
          needsReview: false,
          options: [...content.options],
          question: content.question,
          teaser: content.teaser ?? "",
        },
        target: [scriptVersions.episodeId, scriptVersions.language],
      })
      .run();
    for (const line of content.lines) {
      tx.insert(scriptVersionLines)
        .values({ ...line, episodeId, language })
        .run();
    }
  });
};

/** Writes the extra-language closing teaser. Pictures and line ids stay. */
export const setVersionTeaser = (
  db: Database,
  episodeId: EpisodeId,
  language: Language,
  teaser: string,
): void => {
  const version = findScriptVersion(db, episodeId, language);
  if (!version) {
    throw new Error("This language has no lines yet. Write them first");
  }
  if (version.teaser === teaser) {
    return;
  }
  db.update(scriptVersions)
    .set({ approvedAt: null, needsReview: true, teaser })
    .where(and(eq(scriptVersions.episodeId, episodeId), eq(scriptVersions.language, language)))
    .run();
};

export const approveScriptVersion = (
  db: Database,
  episodeId: EpisodeId,
  language: Language,
): boolean =>
  db
    .update(scriptVersions)
    .set({ approvedAt: new Date(), needsReview: false })
    .where(and(eq(scriptVersions.episodeId, episodeId), eq(scriptVersions.language, language)))
    .returning()
    .all().length > 0;

export const deleteScriptVersion = (
  db: Database,
  episodeId: EpisodeId,
  language: Language,
): void => {
  db.transaction((tx) => {
    tx.delete(scriptVersionLines)
      .where(
        and(eq(scriptVersionLines.episodeId, episodeId), eq(scriptVersionLines.language, language)),
      )
      .run();
    tx.delete(scriptVersions)
      .where(and(eq(scriptVersions.episodeId, episodeId), eq(scriptVersions.language, language)))
      .run();
  });
};

export const markVersionForReview = (
  db: Database,
  episodeId: EpisodeId,
  language: Language,
  content: VersionContent,
): void => {
  db.transaction((tx) => {
    tx.delete(scriptVersionLines)
      .where(
        and(eq(scriptVersionLines.episodeId, episodeId), eq(scriptVersionLines.language, language)),
      )
      .run();
    tx.update(scriptVersions)
      .set({
        approvedAt: null,
        hook: content.hook,
        needsReview: true,
        options: [...content.options],
        question: content.question,
        teaser: content.teaser ?? "",
      })
      .where(and(eq(scriptVersions.episodeId, episodeId), eq(scriptVersions.language, language)))
      .run();
    for (const line of content.lines) {
      tx.insert(scriptVersionLines)
        .values({ ...line, episodeId, language })
        .run();
    }
  });
};
