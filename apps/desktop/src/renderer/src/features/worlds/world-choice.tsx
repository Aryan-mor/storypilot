import { useState, type ReactNode } from "react";
import { OptionField } from "@/components/option-field";
import { DEFAULT_WORLD, type WorldId } from "@packages/db/worlds/worlds";
import { useWorldName, useWorlds } from "./use-worlds";

interface WorldChoiceProps {
  /** What belongs below, given the chosen world. */
  children: (world: WorldId) => ReactNode;
  firstWorld?: WorldId;
}

/** Asks for the world of something new. */
export const WorldChoice = ({ children, firstWorld = DEFAULT_WORLD }: WorldChoiceProps) => {
  const [world, setWorld] = useState(firstWorld);
  const worlds = useWorlds();
  const worldName = useWorldName();

  return (
    <div className="space-y-4">
      <OptionField
        label="World"
        onChange={setWorld}
        options={worlds.map(({ id }) => id)}
        titleOf={worldName}
        value={world}
      />
      {children(world)}
    </div>
  );
};
