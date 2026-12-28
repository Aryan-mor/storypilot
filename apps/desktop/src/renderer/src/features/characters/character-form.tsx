import { useState, type Dispatch, type SetStateAction } from "react";
import { OptionField } from "@/components/option-field";
import { SavedPicture } from "@/components/saved-picture";
import { TextForm } from "@/components/text-form";
import { builtInOutfit } from "@/features/worlds/outfit-pictures";
import { useWorlds, type KindView, type WorldView } from "@/features/worlds/use-worlds";
import type { Kind, WorldId } from "@packages/db/worlds/worlds";
import { CHARACTER_FIELDS, NEW_CHARACTER_FIELDS } from "./character-fields";

interface CharacterText {
  description: string;
  name: string;
}

/** True when the user wrote nothing of their own yet. */
const isUntouched = (description: string, worlds: readonly WorldView[]): boolean =>
  description === "" ||
  worlds.some(({ kinds }) => kinds.some((kind) => kind.firstDescription === description));

const OutfitPreview = ({ kind, world }: { kind: KindView; world: WorldId }) => {
  const builtIn = builtInOutfit(world, kind.id);
  if (builtIn) {
    return <img alt="The outfit on the sheet" className="w-full rounded-md" src={builtIn} />;
  }
  return kind.picture ? (
    <SavedPicture
      alt="The outfit on the sheet"
      className="w-full rounded-md"
      key={kind.picture}
      name={kind.picture}
    />
  ) : (
    <p className="text-xs text-pretty text-muted-foreground">
      Give this kind an outfit picture on the Worlds page before its sheet is drawn.
    </p>
  );
};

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
  const worlds = useWorlds();
  const kinds = worlds.find(({ id }) => id === world)?.kinds ?? [];
  // A kind that another world had is not chosen in this one.
  const kind = kinds.find(({ id }) => id === chosen);

  const choose = (next: Kind, setText: Dispatch<SetStateAction<CharacterText>>): void => {
    setChosen(next);
    const first = kinds.find(({ id }) => id === next)?.firstDescription;
    if (isNew && first) {
      setText((old) =>
        isUntouched(old.description, worlds) ? { ...old, description: first } : old,
      );
    }
  };

  return (
    <TextForm
      aside={(setText) => (
        <div className="w-32 space-y-2">
          {kinds.length === 0 ? (
            <p className="text-xs text-pretty text-muted-foreground">
              This world has no kinds yet. Add one on the Worlds page.
            </p>
          ) : (
            <OptionField
              label="Kind"
              onChange={(next) => {
                choose(next, setText);
              }}
              options={kinds.map(({ id }) => id)}
              placeholder="Choose"
              titleOf={(option) => kinds.find(({ id }) => id === option)?.name ?? ""}
              value={kind?.id ?? ""}
            />
          )}
          {kind ? <OutfitPreview kind={kind} world={world} /> : null}
        </div>
      )}
      fields={isNew ? NEW_CHARACTER_FIELDS : CHARACTER_FIELDS}
      firstText={firstText}
      isMissing={isNew && !kind}
      onSubmit={(text) => onSubmit({ ...text, ...(kind ? { kind: kind.id } : {}) })}
      submitText={submitText}
    />
  );
};
