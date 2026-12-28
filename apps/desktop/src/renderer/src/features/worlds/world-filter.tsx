import { useState } from "react";
import { OptionField } from "@/components/option-field";
import { WORLDS } from "@packages/core/worlds/worlds";
import { DEFAULT_WORLD, WORLD_IDS, type WorldId } from "@packages/db/worlds/worlds";

type Filter = WorldId | "all";

const OPTIONS: readonly Filter[] = ["all", ...WORLD_IDS];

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

export const WorldFilter = ({ onChange, value }: WorldFilterProps) => (
  <div className="max-w-72">
    <OptionField
      label="World"
      onChange={onChange}
      options={OPTIONS}
      titleOf={(option) => (option === "all" ? "All worlds" : WORLDS[option].name)}
      value={value}
    />
  </div>
);
