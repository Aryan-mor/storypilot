import { z } from "zod";
import {
  MAX_CAPTION_LENGTH,
  MAX_HASHTAGS,
  MAX_TITLE_LENGTH,
  MIN_HASHTAGS,
  postContent,
  toHashtags,
} from "./publish-limits";

// YouTube takes neither sign.
const plainText = z
  .string()
  .trim()
  .regex(/^[^<>]*$/, "Leave out the signs < and >");

const hashtags = z
  .array(z.string())
  .transform((words) => toHashtags(words.join(" ")))
  .pipe(z.array(z.string()).max(MAX_HASHTAGS, `Use at most ${MAX_HASHTAGS} hashtags`));

const fields = {
  caption: plainText,
  hashtags,
  title: plainText.max(MAX_TITLE_LENGTH, `The title has at most ${MAX_TITLE_LENGTH} characters`),
};

interface Text {
  caption: string;
  hashtags: readonly string[];
}

const fits = ({ caption, hashtags: tags }: Text): boolean =>
  postContent(caption, tags).length <= MAX_CAPTION_LENGTH;

const TOO_LONG = `The caption with its hashtags has at most ${MAX_CAPTION_LENGTH} characters`;

/** A text that is saved, which may not be complete yet. */
export const draftTextSchema = z.object(fields).refine(fits, TOO_LONG);

/** A text that is complete enough to go out. */
export const postTextSchema = z
  .object({
    caption: fields.caption.min(1, "Write a caption"),
    hashtags: hashtags.pipe(
      z.array(z.string()).min(MIN_HASHTAGS, `Use at least ${MIN_HASHTAGS} hashtags`),
    ),
    title: fields.title.min(1, "Write a title"),
  })
  .refine(fits, TOO_LONG);

export type PostText = z.output<typeof postTextSchema>;
