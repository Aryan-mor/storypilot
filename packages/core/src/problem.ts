import { onlyProblem, toProblem, type Problem } from "@packages/bridge/problem";

export const CHARACTER_GONE = "This character no longer exists";
export const EPISODE_GONE = "This episode no longer exists";
export const LOOK_GONE = "This look no longer exists";
export const PLACE_GONE = "This place no longer exists";
export const PROJECT_GONE = "This project no longer exists";
export const STORY_GONE = "This story no longer exists";

/** The user approved something else than what is there now. */
export const REPLACED = "This picture was replaced. Look at the new one first";

export const RECORDING_REPLACED = "This recording was replaced. Listen to the new one first";

export { onlyProblem, type Problem, toProblem };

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
