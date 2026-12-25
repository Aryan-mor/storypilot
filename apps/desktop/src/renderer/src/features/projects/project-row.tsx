import { ActionMenu } from "@/components/action-menu";
import { DeleteDialog } from "@/components/delete-dialog";
import { FormDialog } from "@/components/form-dialog";
import { ItemRow } from "@/components/item-list";
import { RenameDialog } from "@/components/rename-dialog";
import { ChooseCharactersForm } from "@/features/characters/choose-characters-form";
import { problemOf } from "@/lib/command-result";
import { CHARACTERS } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import { MAX_PROJECT_NAME_LENGTH } from "@packages/core/projects/project-limits";

const countText = (count: number): string =>
  count === 0 ? "No characters yet" : `${count} ${count === 1 ? "character" : "characters"}`;

interface ProjectRowProps {
  /** The whole library. */
  characters: CommandOutput<"characters.list">;
  onChanged: () => Promise<void>;
  project: CommandOutput<"projects.rename">;
}

export const ProjectRow = ({ characters, onChanged, project: { id, name } }: ProjectRowProps) => {
  const chosenIds = characters
    .filter(({ projectIds }) => projectIds.includes(id))
    .map((character) => character.id);

  const choose = async (characterIds: string[]): Promise<string> => {
    const result = await window.storypilot.run("projects.chooseCharacters", { characterIds, id });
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
                    <ChooseCharactersForm
                      characters={characters}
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
      detail={countText(chosenIds.length)}
      title={name}
    />
  );
};
