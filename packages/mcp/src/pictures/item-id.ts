import { z } from "zod";
import { sceneIdSchema, scriptPlaceIdSchema, shotIdSchema } from "@packages/db/scripts/script-id";

/** An item of storyboard_get: a place, the main picture of a scene, or a shot. */
export const itemIdSchema = z.union([scriptPlaceIdSchema, sceneIdSchema, shotIdSchema]);
