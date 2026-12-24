import { FormDialog } from "@/components/form-dialog";
import { CharacterForm, type CharacterText } from "./character-form";

interface EditCharacterProps {
  character: CharacterText;
  /** Returns the problem, or an empty text when it worked. */
  onSave: (text: CharacterText) => Promise<string>;
}

export const EditCharacter = ({
  character: { description, name, outfit },
  onSave,
}: EditCharacterProps) => (
  <FormDialog
    buttonText="Edit"
    description="After new looks or a new outfit, the sheets that show them need your approval again."
    title="Edit character"
  >
    {(finish) => (
      <CharacterForm
        firstText={{ description, name, outfit }}
        onSubmit={async (text) => finish(await onSave(text))}
        submitText="Save"
      />
    )}
  </FormDialog>
);
