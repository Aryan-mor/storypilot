import { z } from "zod";

export const CHARACTER_GONE = "This character no longer exists";
export const EPISODE_GONE = "This episode no longer exists";
export const LOOK_GONE = "This look no longer exists";
export const PLACE_GONE = "This place no longer exists";
export const PROJECT_GONE = "This project no longer exists";
export const SHOT_GONE = "The script has no shot with this id. Read it again with scripts_get";
export const STORY_GONE = "This story no longer exists";

/** The user approved something else than what is there now. */
export const REPLACED = "This picture was replaced. Look at the new one first";

export const RECORDING_REPLACED = "This recording was replaced. Listen to the new one first";

/** A failure the user can read. */
export interface Problem {
  ok: false;
  problem: string;
}

/** Leaves out what only the API needs to know about a failure. */
export const onlyProblem = ({ problem }: Problem): Problem => ({ ok: false, problem });

export const toProblem = (error: unknown): Problem => {
  if (error instanceof z.ZodError) {
    return { ok: false, problem: error.issues.map(({ message }) => message).join(". ") };
  }
  return { ok: false, problem: error instanceof Error ? error.message : String(error) };
};

/** Runs work for the UI, which gets a problem to show instead of an error. */
export const attempt = async <Result>(
  work: () => Promise<Result> | Result,
): Promise<Problem | Result> => {
  try {
    return await work();
  } catch (error) {
    return toProblem(error);
  }
};
