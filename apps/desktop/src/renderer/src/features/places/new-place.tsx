import { FormDialogButton } from "@/components/form-dialog-button";
import { TextForm } from "@/components/text-form";
import { WorldChoice } from "@/features/worlds/world-choice";
import { problemOf } from "@/lib/command-result";
import type { WorldId } from "@packages/db/worlds/worlds";
import { PLACE_FIELDS } from "./place-fields";

interface NewPlaceProps {
  /** The episode that uses the new place, if any. */
  episodeId?: string;
  firstWorld?: WorldId;
  onChanged: () => Promise<void>;
  /** The world of the episode's story, which leaves nothing to choose. */
  storyWorld?: WorldId;
}

export const NewPlace = ({ episodeId, firstWorld, onChanged, storyWorld }: NewPlaceProps) => (
  <FormDialogButton
    buttonText="New place"
    description="The place is drawn from these words, and you approve the picture."
    title="New place"
  >
    {(finish) => {
      const form = (world: WorldId) => (
        <TextForm
          fields={PLACE_FIELDS}
          firstText={{ description: "", name: "" }}
          onSubmit={async (text) => {
            const input = { ...text, episodeId, world };
            const result = await window.storypilot.run("places.create", input);
            await onChanged();
            return finish(problemOf(result));
          }}
          submitText="Add place"
        />
      );
      return storyWorld ? (
        form(storyWorld)
      ) : (
        <WorldChoice {...(firstWorld ? { firstWorld } : {})}>{form}</WorldChoice>
      );
    }}
  </FormDialogButton>
);
