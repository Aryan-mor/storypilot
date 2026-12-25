import { FormDialogButton } from "@/components/form-dialog-button";
import { TextForm } from "@/components/text-form";
import { problemOf } from "@/lib/command-result";
import { PLACE_FIELDS } from "./place-fields";

interface NewPlaceProps {
  /** The episode that uses the new place, if any. */
  episodeId?: string;
  onChanged: () => Promise<void>;
}

export const NewPlace = ({ episodeId, onChanged }: NewPlaceProps) => (
  <FormDialogButton
    buttonText="New place"
    description="Flow draws the place from these words, and you approve the picture."
    title="New place"
  >
    {(finish) => (
      <TextForm
        fields={PLACE_FIELDS}
        firstText={{ description: "", name: "" }}
        onSubmit={async (text) => {
          const result = await window.storypilot.run("places.create", { ...text, episodeId });
          await onChanged();
          return finish(problemOf(result));
        }}
        submitText="Add place"
      />
    )}
  </FormDialogButton>
);
