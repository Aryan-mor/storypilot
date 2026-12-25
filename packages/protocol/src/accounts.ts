import { z } from "zod";
import { MAX_ACCOUNTS } from "./limits";

/** The addresses of the Google accounts that StoryPilot may use, in the order to try them. */
export const accountsSchema = z
  .array(z.string().trim().toLowerCase().pipe(z.email()))
  .max(MAX_ACCOUNTS);
