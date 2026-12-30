import { ChooseForm } from "@/components/choose-form";
import { EmptyState } from "@/components/empty-state";
import { FormDialogButton } from "@/components/form-dialog-button";
import { CharacterCard } from "@/features/characters/character-card";
import { NewCharacter } from "@/features/characters/new-character";
import { problemOf } from "@/lib/command-result";
import { PROJECTS } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import type { Language } from "@packages/db/episodes/languages";
import type { WorldId } from "@packages/db/worlds/worlds";

interface CastPanelProps {
  cast: CommandOutput<"characters.list">;
  episodeId: string;
  extraLanguages: readonly Language[];
  isBusy: boolean;
  library: CommandOutput<"characters.list">;
  onChanged: () => Promise<void>;
  projectId: string;
  /** The world of the story. */
  world: WorldId;
}

/** The characters of one episode, chosen from those of its project and world. */
export const CastPanel = ({
  cast,
  episodeId,
  extraLanguages,
  isBusy,
  library,
  onChanged,
  projectId,
  world,
}: CastPanelProps) => {
  const isEmpty = cast.length === 0;
  const castIds = cast.map(({ id }) => id);
  const options = library.filter(
    (character) =>
      castIds.includes(character.id) ||
      (character.world === world &&
        character.projectIds.some((candidate) => candidate === projectId)),
  );

  const choose = async (characterIds: string[]): Promise<string> => {
    const input = { characterIds, id: episodeId };
    const result = await window.storypilot.run("episodes.chooseCharacters", input);
    await onChanged();
    return problemOf(result);
  };

  const buttons = (
    <div className="flex shrink-0 gap-2">
      <FormDialogButton
        buttonText="Choose characters"
        description="These are the characters of the project in the world of this story. Choose more for the project on the Projects page."
        title="Choose characters"
        variant="outline"
      >
        {(finish) => (
          <ChooseForm
            items={options}
            chosenIds={castIds}
            emptyText="The project has no characters of this world yet. Choose some on the Projects page, or add a new one here."
            onSubmit={async (ids) => finish(await choose(ids))}
            source={PROJECTS}
          />
        )}
      </FormDialogButton>
      <NewCharacter episodeId={episodeId} onChanged={onChanged} storyWorld={world} />
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="max-w-xl flex-1 basis-80 text-sm text-pretty text-muted-foreground">
          Only these characters can appear in the script. A change here also changes them in the
          library, but shots that are already drawn stay as they are.
        </p>
        {isEmpty ? null : buttons}
      </div>
      {isEmpty ? (
        <EmptyState action={buttons}>No characters in this episode yet.</EmptyState>
      ) : null}
      {cast.map((character) => (
        <CharacterCard
          character={character}
          extraLanguages={extraLanguages}
          isBusy={isBusy}
          key={character.id}
          onChanged={onChanged}
        />
      ))}
    </div>
  );
};
