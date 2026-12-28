import { brandedText } from "../branded-text";
import { kindSchema, worldIdSchema } from "./world-id";
import { DEFAULT_WORLD } from "./worlds";

const worldId = brandedText(worldIdSchema);

export const worldColumn = () => worldId("world").notNull().default(DEFAULT_WORLD);

export const kindColumn = brandedText(kindSchema);
