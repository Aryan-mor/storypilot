import type { Kind, Subject } from "@packages/db/worlds/worlds";
import type { World } from "./world";

/** A character without a kind is from before the app asked for one, and counts as an adult. */
export const subjectOf = (world: World, kind: Kind | null): Subject =>
  (kind ? world.kinds[kind]?.subject : undefined) ?? "adult";
