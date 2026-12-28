import { useState, type Dispatch, type SetStateAction } from "react";
import { OptionField } from "@/components/option-field";
import { TextForm } from "@/components/text-form";
import { kindsOf, WORLDS } from "@packages/core/worlds/worlds";
import { WORLD_IDS, type Kind, type WorldId } from "@packages/db/worlds/worlds";
import { CHARACTER_FIELDS, NEW_CHARACTER_FIELDS } from "./character-fields";
import { OUTFIT_PICTURES } from "./outfit-pictures";

const TITLES: Record<Kind, string> = { demon: "Demon", man: "Man", woman: "Woman" };

interface CharacterText {
  description: string;
  name: string;
}

/** True when the user wrote nothing of their own yet. */
const isUntouched = (description: string): boolean =>
  description === "" ||
  WORLD_IDS.some((id) =>
    Object.values(WORLDS[id].kinds).some((words) => words.firstDescription === description),
  );

interface CharacterFormProps {
  firstKind?: Kind | null;
  firstText: CharacterText;
  /** A new character has to get a kind, and starts with the description of it. */
  isNew?: boolean;
  /** Returns the problem, or an empty text when it worked. */
  onSubmit: (character: CharacterText & { kind?: Kind }) => Promise<string>;
  submitText: string;
  world: WorldId;
}

export const CharacterForm = ({
  firstKind,
  firstText,
  isNew = false,
  onSubmit,
  submitText,
  world,
}: CharacterFormProps) => {
  const [chosen, setChosen] = useState<Kind | "">(firstKind ?? "");
  const { kinds } = WORLDS[world];
  // A kind that another world had is not chosen in this one.
  const kind = chosen && kinds[chosen] ? chosen : "";
  const picture = kind ? OUTFIT_PICTURES[world][kind] : undefined;

  const choose = (next: Kind, setText: Dispatch<SetStateAction<CharacterText>>): void => {
    setChosen(next);
    const first = kinds[next]?.firstDescription;
    if (isNew && first) {
      setText((old) => (isUntouched(old.description) ? { ...old, description: first } : old));
    }
  };

  return (
    <TextForm
      aside={(setText) => (
        <div className="w-32 space-y-2">
          <OptionField
            label="Kind"
            onChange={(next) => {
              choose(next, setText);
            }}
            options={kindsOf(world)}
            placeholder="Choose"
            titleOf={(option) => TITLES[option]}
            value={kind}
          />
          {picture ? (
            <img alt="The outfit on the sheet" className="w-full rounded-md" src={picture} />
          ) : null}
        </div>
      )}
      fields={isNew ? NEW_CHARACTER_FIELDS : CHARACTER_FIELDS}
      firstText={firstText}
      isMissing={isNew && kind === ""}
      onSubmit={(text) => onSubmit({ ...text, ...(kind ? { kind } : {}) })}
      submitText={submitText}
    />
  );
};
