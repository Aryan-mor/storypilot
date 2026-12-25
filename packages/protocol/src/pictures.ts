import { z } from "zod";
import { accountsSchema } from "./accounts";
import { flowProjectChoiceSchema, flowProjectPathSchema } from "./flow-project";
import {
  MAX_FILE_BYTES,
  MAX_PART_LENGTH,
  MAX_PROBLEM_LENGTH,
  MAX_PROMPT_LENGTH,
  MAX_REFERENCES,
} from "./limits";
import {
  PICTURE_MEDIA_TYPES,
  PICTURE_SHAPES,
  PICTURE_SIZES,
  PICTURE_STEPS,
} from "./picture-options";

/** Announces a file. Its bytes follow in `filePart` messages. */
export const fileInfoSchema = z.object({
  bytes: z.number().int().positive().max(MAX_FILE_BYTES),
  mediaType: z.enum(PICTURE_MEDIA_TYPES),
});
export type FileInfo = z.infer<typeof fileInfoSchema>;

export const pictureRequestSchema = z.object({
  prompt: z.string().trim().min(1).max(MAX_PROMPT_LENGTH),
  shape: z.enum(PICTURE_SHAPES),
  size: z.enum(PICTURE_SIZES),
});
export type PictureRequest = z.infer<typeof pictureRequestSchema>;

const id = z.uuid();
const filePartSchema = z.object({
  data: z.base64().min(1).max(MAX_PART_LENGTH),
  id,
  type: z.literal("filePart"),
});

/** What the app asks the extension to do in Flow. */
export const pictureOrderSchema = z.discriminatedUnion("type", [
  z.object({
    accounts: accountsSchema.optional(),
    /** Without it, the extension uses a project of its own for tests. */
    flowProject: flowProjectChoiceSchema.optional(),
    id,
    references: z.array(fileInfoSchema).max(MAX_REFERENCES),
    request: pictureRequestSchema,
    type: z.literal("pictureStart"),
  }),
  filePartSchema,
  z.object({ id, type: z.literal("pictureStop") }),
]);
export type PictureOrder = z.infer<typeof pictureOrderSchema>;

/** What the extension reports about the picture. */
export const pictureReportSchema = z.discriminatedUnion("type", [
  z.object({ id, step: z.enum(PICTURE_STEPS), type: z.literal("pictureStep") }),
  /** Sent only for an order that chose a Flow project. */
  z.object({ id, path: flowProjectPathSchema, type: z.literal("flowProjectOpened") }),
  z.object({ file: fileInfoSchema, id, type: z.literal("pictureFile") }),
  filePartSchema,
  z.object({
    id,
    /** Flow itself warned about limits or activity, so nothing may start until the user looked. */
    isWarning: z.boolean(),
    problem: z.string().min(1).max(MAX_PROBLEM_LENGTH),
    type: z.literal("pictureFailed"),
  }),
]);
export type PictureReport = z.infer<typeof pictureReportSchema>;
