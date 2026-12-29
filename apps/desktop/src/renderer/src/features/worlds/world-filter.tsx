import { FilterSelect } from "@/components/filter-select";
import { useKeptState } from "@/lib/use-kept-state";
import { DEFAULT_WORLD, type WorldId } from "@packages/db/worlds/worlds";
import { useWorldName, useWorlds } from "./use-worlds";

type Filter = WorldId | "all";

/** Shows the items of one world, or of all of them. `page` remembers the choice. */
export const useWorldFilter = <Item extends { world: WorldId }>(
  page: string,
  items: readonly Item[],
) => {
  const worlds = useWorlds();
  const [chosen, setFilter] = useKeptState(`${page}.world`, "all");
  // A world that was deleted since then is not chosen any more.
  const filter: Filter = worlds.find(({ id }) => id === chosen)?.id ?? "all";

  return {
    filter,
    /** What something new starts with, so that the filter keeps showing it. */
    firstWorld: filter === "all" ? DEFAULT_WORLD : filter,
    setFilter,
    shown: filter === "all" ? items : items.filter(({ world }) => world === filter),
  };
};

interface WorldFilterProps {
  onChange: (filter: Filter) => void;
  value: Filter;
}

export const WorldFilter = ({ onChange, value }: WorldFilterProps) => {
  const worlds = useWorlds();
  const worldName = useWorldName();
  const options: readonly Filter[] = ["all", ...worlds.map(({ id }) => id)];

  return (
    <FilterSelect
      label="World"
      onChange={(next) => {
        onChange(options.find((option) => option === next) ?? "all");
      }}
      options={options.map((option) => ({
        title: option === "all" ? "All worlds" : worldName(option),
        value: option,
      }))}
      value={value}
    />
  );
};
