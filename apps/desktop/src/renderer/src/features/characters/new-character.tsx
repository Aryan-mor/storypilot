import { FormDialogButton } from "@/components/form-dialog-button";
import { WorldChoice } from "@/features/worlds/world-choice";
import { problemOf } from "@/lib/command-result";
import type { WorldId } from "@packages/db/worlds/worlds";
import { CharacterForm } from "./character-form";

interface NewCharacterProps {
  /** The episode that uses the new character, if any. */
  episodeId?: string;
  firstWorld?: WorldId;
  onChanged: () => Promise<void>;
  /** The world of the episode's story, which leaves nothing to choose. */
  storyWorld?: WorldId;
}

export const NewCharacter = ({
  episodeId,
  firstWorld,
  onChanged,
  storyWorld,
}: NewCharacterProps) => (
  <FormDialogButton
    buttonText="New character"
    description="The sheet is drawn from these words, and you approve it. Other outfits are looks, which you add later."
    title="New character"
  >
    {(finish) => {
      const form = (world: WorldId) => (
        <CharacterForm
          firstText={{ description: "", name: "" }}
          isNew
          onSubmit={async ({ kind, ...text }) => {
            if (!kind) {
              return "Choose a kind";
            }
            const input = { ...text, episodeId, kind, world };
            const result = await window.storypilot.run("characters.create", input);
            await onChanged();
            return finish(problemOf(result));
          }}
          submitText="Add character"
          world={world}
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
