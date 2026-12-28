import { DEFAULT_WORLD, type WorldId } from "@packages/db/worlds/worlds";
import { useWorldName } from "./use-worlds";

/** For a list that mixes worlds: names the world of everything that is not real. */
export const useWithWorldName = () => {
  const worldName = useWorldName();
  return <Item extends { name: string; world: WorldId }>(item: Item): Item =>
    item.world === DEFAULT_WORLD
      ? item
      : { ...item, name: `${item.name} (${worldName(item.world)})` };
};
