import { and, eq } from "drizzle-orm";
import type { Database } from "../database";
import type { EpisodeId } from "../episodes/episode-id";
import type { RecordingId } from "./recording-file";
import { episodeRecordings, type EpisodeRecording } from "./table";

export const listEpisodeRecordings = (db: Database, episodeId: EpisodeId): EpisodeRecording[] =>
  db.select().from(episodeRecordings).where(eq(episodeRecordings.episodeId, episodeId)).all();

/** Replaces the recording under this key. The new one is not approved yet. */
export const saveEpisodeRecording = (
  db: Database,
  recording: Omit<EpisodeRecording, "approvedAt">,
): void => {
  const row = { ...recording, approvedAt: null };
  db.insert(episodeRecordings)
    .values(row)
    .onConflictDoUpdate({
      set: row,
      target: [episodeRecordings.episodeId, episodeRecordings.key],
    })
    .run();
};

export const approveEpisodeRecording = (
  db: Database,
  episodeId: EpisodeId,
  id: RecordingId,
): void => {
  db.update(episodeRecordings)
    .set({ approvedAt: new Date() })
    .where(and(eq(episodeRecordings.episodeId, episodeId), eq(episodeRecordings.id, id)))
    .run();
};
