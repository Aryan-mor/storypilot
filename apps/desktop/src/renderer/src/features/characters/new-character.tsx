import { FormDialogButton } from "@/components/form-dialog-button";
import { TextForm } from "@/components/text-form";
import { problemOf } from "@/lib/command-result";
import { CHARACTER_FIELDS } from "./character-fields";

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
      <TextForm
        fields={CHARACTER_FIELDS}
        firstText={{ description: "", name: "" }}
        onSubmit={async (text) => {
          const result = await window.storypilot.run("characters.create", { ...text, episodeId });
          await onChanged();
          return finish(problemOf(result));
        }}
        submitText="Add character"
      />
    )}
  </FormDialogButton>
);
