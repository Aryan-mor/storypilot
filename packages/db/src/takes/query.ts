import { and, asc, eq, ne } from "drizzle-orm";
import type { Database } from "../database";
import type { EpisodeId } from "../episodes/episode-id";
import { episodeTakes, type EpisodeTake } from "./table";
import type { TakeId } from "./take-id";

/** The oldest first. */
export const listEpisodeTakes = (db: Database, episodeId: EpisodeId): EpisodeTake[] =>
  db
    .select()
    .from(episodeTakes)
    .where(eq(episodeTakes.episodeId, episodeId))
    .orderBy(asc(episodeTakes.createdAt))
    .all();

export const findTake = (db: Database, id: TakeId): EpisodeTake | undefined =>
  db.select().from(episodeTakes).where(eq(episodeTakes.id, id)).get();

export const listTakeIds = (db: Database): TakeId[] =>
  db
    .select({ id: episodeTakes.id })
    .from(episodeTakes)
    .all()
    .map(({ id }) => id);

export const insertTake = (db: Database, take: Omit<EpisodeTake, "approvedAt">): void => {
  db.insert(episodeTakes)
    .values({ ...take, approvedAt: null })
    .run();
};

/** Approves this take instead of another one of the same shot. */
export const approveTake = (db: Database, { episodeId, id, key }: EpisodeTake): void => {
  db.transaction((tx) => {
    tx.update(episodeTakes)
      .set({ approvedAt: null })
      .where(
        and(
          eq(episodeTakes.episodeId, episodeId),
          eq(episodeTakes.key, key),
          ne(episodeTakes.id, id),
        ),
      )
      .run();
    tx.update(episodeTakes).set({ approvedAt: new Date() }).where(eq(episodeTakes.id, id)).run();
  });
};

export const deleteTake = (db: Database, id: TakeId): void => {
  db.delete(episodeTakes).where(eq(episodeTakes.id, id)).run();
};
