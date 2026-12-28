import { useState } from "react";
import { OptionField } from "@/components/option-field";
import { DEFAULT_WORLD, type WorldId } from "@packages/db/worlds/worlds";
import { useWorldName, useWorlds } from "./use-worlds";

type Filter = WorldId | "all";

/** Shows the items of one world, or of all of them. */
export const useWorldFilter = <Item extends { world: WorldId }>(items: readonly Item[]) => {
  const [filter, setFilter] = useState<Filter>("all");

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
    <div className="max-w-72">
      <OptionField
        label="World"
        onChange={onChange}
        options={options}
        titleOf={(option) => (option === "all" ? "All worlds" : worldName(option))}
        value={value}
      />
    </div>
  );
};
