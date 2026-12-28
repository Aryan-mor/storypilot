import { WORLDS } from "@packages/core/worlds/worlds";
import { DEFAULT_WORLD, type WorldId } from "@packages/db/worlds/worlds";

/** For a list that mixes worlds: names the world of everything that is not real. */
export const withWorldName = <Item extends { name: string; world: WorldId }>(item: Item): Item =>
  item.world === DEFAULT_WORLD
    ? item
    : { ...item, name: `${item.name} (${WORLDS[item.world].name})` };
