/** YouTube's limit. */
export const MAX_TITLE_LENGTH = 100;
/** Instagram's limit for the caption with its hashtags. */
export const MAX_CAPTION_LENGTH = 2200;
/** For what the user wants changed in a text. */
export const MAX_NOTES_LENGTH = 2000;
export const MIN_HASHTAGS = 3;
export const MAX_HASHTAGS = 5;

/** Reads the hashtags of one line of text, each with its `#`. */
export const toHashtags = (text: string): string[] =>
  text
    .split(/[\s,،#]+/)
    .filter(Boolean)
    .map((word) => `#${word}`);

/** What stands under the video: the caption and then the hashtags. */
export const postContent = (caption: string, hashtags: readonly string[]): string =>
  [caption.trim(), hashtags.join(" ")].filter(Boolean).join("\n\n");
