import type { WorldId } from "@packages/db/worlds/worlds";
import { REAL } from "./real";
import type { World } from "./world";

export const WORLDS: Record<WorldId, World> = { real: REAL };
