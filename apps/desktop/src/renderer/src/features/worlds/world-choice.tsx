import { useState, type ReactNode } from "react";
import { OptionField } from "@/components/option-field";
import { WORLDS } from "@packages/core/worlds/worlds";
import { DEFAULT_WORLD, WORLD_IDS, type WorldId } from "@packages/db/worlds/worlds";

interface WorldChoiceProps {
  /** What belongs below, given the chosen world. */
  children: (world: WorldId) => ReactNode;
  firstWorld?: WorldId;
}

/** Asks for the world of something new. */
export const WorldChoice = ({ children, firstWorld = DEFAULT_WORLD }: WorldChoiceProps) => {
  const [world, setWorld] = useState(firstWorld);

  return (
    <div className="space-y-4">
      <OptionField
        label="World"
        onChange={setWorld}
        options={WORLD_IDS}
        titleOf={(option) => WORLDS[option].name}
        value={world}
      />
      {children(world)}
    </div>
  );
};
