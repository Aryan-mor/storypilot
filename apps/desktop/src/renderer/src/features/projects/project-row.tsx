import { ActionMenu } from "@/components/action-menu";
import { ChooseForm } from "@/components/choose-form";
import { DeleteDialog } from "@/components/delete-dialog";
import { FormDialog } from "@/components/form-dialog";
import { ItemRow } from "@/components/item-list";
import { RenameDialog } from "@/components/rename-dialog";
import { ProjectChannelsForm } from "@/features/publish/project-channels-form";
import { useWithWorldName } from "@/features/worlds/world-names";
import { problemOf } from "@/lib/command-result";
import { CHARACTERS, PLACES } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import { MAX_PROJECT_NAME_LENGTH } from "@packages/core/projects/project-limits";

const countText = (count: number, noun: "character" | "place"): string =>
  `${count} ${count === 1 ? noun : `${noun}s`}`;

interface ProjectRowProps {
  /** The whole library. */
  characters: CommandOutput<"characters.list">;
  onChanged: () => Promise<void>;
  /** The whole library. */
  places: CommandOutput<"places.list">;
  project: CommandOutput<"projects.rename">;
}

export const ProjectRow = ({
  characters,
  onChanged,
  places,
  project: { id, name },
}: ProjectRowProps) => {
  const withWorldName = useWithWorldName();
  const chosenIds = characters
    .filter(({ projectIds }) => projectIds.includes(id))
    .map((character) => character.id);
  const placeIds = places
    .filter(({ projectIds }) => projectIds.includes(id))
    .map((place) => place.id);

  const choose = async (characterIds: string[]): Promise<string> => {
    const result = await window.storypilot.run("projects.chooseCharacters", { characterIds, id });
    await onChanged();
    return problemOf(result);
  };

  const choosePlaces = async (nextIds: string[]): Promise<string> => {
    const result = await window.storypilot.run("projects.choosePlaces", { id, placeIds: nextIds });
    await onChanged();
    return problemOf(result);
  };

  const rename = async (nextName: string): Promise<string> => {
    const result = await window.storypilot.run("projects.rename", { id, name: nextName });
    await onChanged();
    return problemOf(result);
  };

  const remove = async (): Promise<string> => {
    const result = await window.storypilot.run("projects.delete", { id });
    await onChanged();
    return problemOf(result);
  };

  return (
    <ItemRow
      actions={
        <ActionMenu
          actions={[
            {
              dialog: (control) => (
                <FormDialog
                  control={control}
                  description="The episodes of this project can use these. An episode that already has a character keeps it."
                  title="Choose characters"
                >
                  {(finish) => (
                    <ChooseForm
                      items={characters.map(withWorldName)}
                      chosenIds={chosenIds}
                      emptyText="There are no characters yet. Add them on the Characters page."
                      onSubmit={async (ids) => finish(await choose(ids))}
                      source={CHARACTERS}
                    />
                  )}
                </FormDialog>
              ),
              label: "Characters",
            },
            {
              dialog: (control) => (
                <FormDialog
                  control={control}
                  description="The episodes of this project can use these. An episode that already has a place keeps it."
                  title="Choose places"
                >
                  {(finish) => (
                    <ChooseForm
                      chosenIds={placeIds}
                      emptyText="There are no places yet. Approve a script, or add them on the Places page."
                      items={places.map(withWorldName)}
                      onSubmit={async (ids) => finish(await choosePlaces(ids))}
                      source={PLACES}
                    />
                  )}
                </FormDialog>
              ),
              label: "Places",
            },
            {
              dialog: (control) => (
                <FormDialog
                  control={control}
                  description="The videos of the stories of this project are posted to these."
                  title="Choose channels"
                >
                  {(finish) => <ProjectChannelsForm finish={finish} projectId={id} />}
                </FormDialog>
              ),
              label: "Channels",
            },
            {
              dialog: (control) => (
                <RenameDialog
                  control={control}
                  description="Only the name changes."
                  label="Name"
                  maxLength={MAX_PROJECT_NAME_LENGTH}
                  name={name}
                  onRename={rename}
                  title="Rename project"
                />
              ),
              label: "Rename",
            },
            {
              dialog: (control) => (
                <DeleteDialog
                  control={control}
                  description="You cannot undo this."
                  name={name}
                  onDelete={remove}
                />
              ),
              isDestructive: true,
              label: "Delete",
            },
          ]}
          name={name}
        />
      }
      detail={`${countText(chosenIds.length, "character")}, ${countText(placeIds.length, "place")}`}
      title={name}
    />
  );
};
