import { and, eq, isNotNull } from "drizzle-orm";
import type { Database } from "../database";
import type { EpisodeId } from "../episodes/episode-id";
import { LANGUAGES, type Language } from "../episodes/languages";
import type { PictureName } from "../pictures/picture-name";
import type { BackgroundSource } from "./cover-states";
import { episodeCovers, type EpisodeCoverRow } from "./table";

export const findEpisodeCover = (
  db: Database,
  episodeId: EpisodeId,
  language: Language,
): EpisodeCoverRow | undefined =>
  db
    .select()
    .from(episodeCovers)
    .where(and(eq(episodeCovers.episodeId, episodeId), eq(episodeCovers.language, language)))
    .get();

/** One row for every language, in the order of `LANGUAGES`. Missing rows are left out. */
export const listEpisodeCovers = (db: Database, episodeId: EpisodeId): EpisodeCoverRow[] => {
  const rows = db.select().from(episodeCovers).where(eq(episodeCovers.episodeId, episodeId)).all();
  return LANGUAGES.flatMap((language) => {
    const row = rows.find((candidate) => candidate.language === language);
    return row ? [row] : [];
  });
};

const upsert = (
  db: Database,
  episodeId: EpisodeId,
  language: Language,
  set: Partial<Omit<EpisodeCoverRow, "episodeId" | "language">>,
): void => {
  db.insert(episodeCovers)
    .values({ approvedAt: null, episodeId, language, ...set })
    .onConflictDoUpdate({ set, target: [episodeCovers.episodeId, episodeCovers.language] })
    .run();
};

/** A new background withdraws the approval and clears the finished cover, so it is rendered again. */
export const saveCoverBackground = (
  db: Database,
  episodeId: EpisodeId,
  language: Language,
  background: { picture: PictureName; source: BackgroundSource },
): void => {
  upsert(db, episodeId, language, {
    approvedAt: null,
    backgroundPicture: background.picture,
    backgroundSource: background.source,
    cover: null,
    problem: null,
    status: "idle",
  });
};

/** The service was asked to draw a background. Its result is saved later, when it arrives. */
export const startCoverGeneration = (
  db: Database,
  episodeId: EpisodeId,
  language: Language,
  prompt: string,
): void => {
  upsert(db, episodeId, language, { problem: null, prompt, status: "working" });
};

export const failCover = (
  db: Database,
  episodeId: EpisodeId,
  language: Language,
  problem: string,
): void => {
  upsert(db, episodeId, language, { problem, status: "failed" });
};

export const saveGeneratedBackground = (
  db: Database,
  episodeId: EpisodeId,
  language: Language,
  picture: PictureName,
): void => {
  upsert(db, episodeId, language, {
    approvedAt: null,
    backgroundPicture: picture,
    backgroundSource: "generated",
    cover: null,
    problem: null,
    status: "idle",
  });
};

/** The finished cover that the background and the texts were just rendered into. */
export const saveRenderedCover = (
  db: Database,
  episodeId: EpisodeId,
  language: Language,
  picture: PictureName,
): void => {
  upsert(db, episodeId, language, { cover: picture, problem: null, status: "idle" });
};

export interface CoverTextInput {
  episodeLabel?: string | null;
  hook?: string | null;
  title?: string | null;
}

/** Any change withdraws the approval and clears the finished cover, so it is rendered again. */
export const setCoverTexts = (
  db: Database,
  episodeId: EpisodeId,
  language: Language,
  texts: CoverTextInput,
): void => {
  upsert(db, episodeId, language, { ...texts, approvedAt: null, cover: null });
};

/** The file name of the approved cover of an episode in one language, if it has one. */
export const findApprovedCover = (
  db: Database,
  episodeId: EpisodeId,
  language: Language,
): PictureName | undefined => {
  const row = findEpisodeCover(db, episodeId, language);
  return row && row.approvedAt !== null && row.cover ? row.cover : undefined;
};

/** False when there is no finished cover to approve yet. */
export const approveEpisodeCover = (
  db: Database,
  episodeId: EpisodeId,
  language: Language,
): boolean =>
  db
    .update(episodeCovers)
    .set({ approvedAt: new Date() })
    .where(
      and(
        eq(episodeCovers.episodeId, episodeId),
        eq(episodeCovers.language, language),
        isNotNull(episodeCovers.cover),
      ),
    )
    .returning()
    .all().length > 0;
