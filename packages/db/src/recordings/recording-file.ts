import { z } from "zod";

export const recordingIdSchema = z.uuid().brand<"RecordingId">();
export type RecordingId = z.infer<typeof recordingIdSchema>;

/** The name of a file in the app's recordings folder. It has no folders, so it cannot lead elsewhere. */
export const recordingNameSchema = z
  .string()
  .regex(/^[0-9a-f-]{36}-\d+\.(?:audio|mp3|wav)$/)
  .brand<"RecordingName">();
export type RecordingName = z.infer<typeof recordingNameSchema>;

/** The sound of one request. A service that speaks line by line makes several for one part. */
export const recordingFileSchema = z.object({
  /** Its lines could not be told apart, so it cannot be used in a video. */
  isUnclear: z.boolean().optional(),
  /** How many lines of the part it speaks, after those of the files before it. */
  lineCount: z.int().positive(),
  mediaType: z.string(),
  name: recordingNameSchema,
});
export type RecordingFile = z.infer<typeof recordingFileSchema>;
