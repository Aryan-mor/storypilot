import { z } from "zod";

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
