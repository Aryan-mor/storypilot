import { DEFAULT_WORLD, type Kind, type WorldId } from "@packages/db/worlds/worlds";
import { kindWords, WORLDS } from "./worlds";

/** Throws for a kind that the world does not have. */
export const checkKind = (world: WorldId, kind: Kind): void => {
  kindWords(world, kind);
};

/** An episode takes only what belongs to the world of its story. */
export const checkWorld = (
  { name, world }: { name: string; world: WorldId },
  wanted: WorldId,
): void => {
  if (world !== wanted) {
    throw new Error(
      `"${name}" belongs to the ${WORLDS[world].name} world, not to ${WORLDS[wanted].name}`,
    );
  }
};

/** The world of a new item, from what the caller and the things around it say. */
export const worldOfNew = (...said: readonly (WorldId | undefined)[]): WorldId => {
  const [world = DEFAULT_WORLD, other] = new Set(said.filter((one) => one !== undefined));
  if (other) {
    throw new Error(
      `This would be in two worlds, ${WORLDS[world].name} and ${WORLDS[other].name}. Leave world out, or use what belongs to one world`,
    );
  }
  return world;
};
