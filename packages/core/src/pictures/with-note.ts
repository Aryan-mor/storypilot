import { MAX_PROMPT_LENGTH } from "@packages/pictures/picture-limits";
import { oneLine } from "./one-line";

/**
 * The prompt with what the user wants different this time. It comes last, so it wins. Every picture
 * of a story goes through here, so this is where a prompt that is too long for Flow is refused.
 */
export const withNote = (prompt: string, note: string | undefined): string => {
  const whole = note ? oneLine([prompt, `Most important for this picture: ${note}`]) : prompt;
  if (whole.length > MAX_PROMPT_LENGTH) {
    throw new Error(
      `The words for this picture are ${whole.length - MAX_PROMPT_LENGTH} characters too long. Shorten the description, the outfit, the note or the words of its world.`,
    );
  }
  return whole;
};
