import { and, eq } from "drizzle-orm";
import type { Database } from "../database";
import type { EpisodeId } from "../episodes/episode-id";
import type { RecordingFile, RecordingId } from "./recording-file";
import { episodeRecordings, type EpisodeRecording } from "./table";

export const listEpisodeRecordings = (db: Database, episodeId: EpisodeId): EpisodeRecording[] =>
  db.select().from(episodeRecordings).where(eq(episodeRecordings.episodeId, episodeId)).all();

/** Where the lines of a new recording of a part wait until all of them are there. */
export const draftKey = (key: string): string => `${key}:new`;

const byKey = (episodeId: EpisodeId, key: string) =>
  and(eq(episodeRecordings.episodeId, episodeId), eq(episodeRecordings.key, key));

/** Makes the draft of a part its recording, in place of the one before. */
export const finishDraft = (db: Database, episodeId: EpisodeId, key: string): void => {
  db.transaction(() => {
    db.delete(episodeRecordings).where(byKey(episodeId, key)).run();
    db.update(episodeRecordings)
      .set({ key })
      .where(byKey(episodeId, draftKey(key)))
      .run();
  });
};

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

const byId = (episodeId: EpisodeId, id: RecordingId) =>
  and(eq(episodeRecordings.episodeId, episodeId), eq(episodeRecordings.id, id));

/** Changes only what is known about the files. The approval stays. */
export const saveRecordingFiles = (
  db: Database,
  episodeId: EpisodeId,
  id: RecordingId,
  files: RecordingFile[],
): void => {
  db.update(episodeRecordings).set({ files }).where(byId(episodeId, id)).run();
};

export const approveEpisodeRecording = (
  db: Database,
  episodeId: EpisodeId,
  id: RecordingId,
): void => {
  db.update(episodeRecordings).set({ approvedAt: new Date() }).where(byId(episodeId, id)).run();
};
