import { MAX_PROMPT_LENGTH } from "@packages/protocol/limits";
import { oneLine } from "./one-line";

/** The prompt with what the user wants different this time. It comes last, so it wins. */
export const withNote = (prompt: string, note: string | undefined): string => {
  if (!note) {
    return prompt;
  }
  const whole = oneLine([prompt, `Most important for this picture: ${note}`]);
  if (whole.length > MAX_PROMPT_LENGTH) {
    throw new Error(
      `This picture's description is long. Shorten your text by ${whole.length - MAX_PROMPT_LENGTH} characters.`,
    );
  }
  return whole;
};
