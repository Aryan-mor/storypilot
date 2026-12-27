import { FormDialogButton } from "@/components/form-dialog-button";
import { problemOf } from "@/lib/command-result";
import { CharacterForm } from "./character-form";

interface NewCharacterProps {
  /** The episode that uses the new character, if any. */
  episodeId?: string;
  onChanged: () => Promise<void>;
}

export const NewCharacter = ({ episodeId, onChanged }: NewCharacterProps) => (
  <FormDialogButton
    buttonText="New character"
    description="The sheet is drawn from these words, and you approve it. Other outfits are looks, which you add later."
    title="New character"
  >
    {(finish) => (
      <CharacterForm
        firstText={{ description: "", name: "" }}
        needsGender
        onSubmit={async ({ gender, ...text }) => {
          if (!gender) {
            return "Choose a gender";
          }
          const input = { ...text, episodeId, gender };
          const result = await window.storypilot.run("characters.create", input);
          await onChanged();
          return finish(problemOf(result));
        }}
        submitText="Add character"
      />
    )}
  </FormDialogButton>
);
