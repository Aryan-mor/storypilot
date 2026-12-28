import { z } from "zod";
import { WORLD_IDS } from "@packages/db/worlds/worlds";

export const worldSchema = z.enum(WORLD_IDS);
