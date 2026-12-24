import { z } from "zod";

/** A short text that a person gives to something. */
export const nameSchema = (emptyProblem: string, maxLength: number) =>
  z.string().trim().min(1, emptyProblem).max(maxLength, `Use at most ${maxLength} characters`);
