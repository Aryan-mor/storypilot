import type { MenuAction } from "@/components/action-menu";
import { ChooseForm } from "@/components/choose-form";
import { DeleteDialog } from "@/components/delete-dialog";
import { FormDialog } from "@/components/form-dialog";
import { RenameDialog } from "@/components/rename-dialog";
import { ProjectChannelsForm } from "@/features/publish/project-channels-form";
import type { WorldView } from "@/features/worlds/use-worlds";
import { problemOf } from "@/lib/command-result";
import { CHARACTERS, PLACES } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import { MAX_PROJECT_NAME_LENGTH } from "@packages/core/projects/project-limits";

interface Choice {
  /** The whole library. */
  items: readonly { id: string; name: string; world: WorldView["id"] }[];
  chosenIds: readonly string[];
}

interface ProjectActionsOptions {
  characters: Choice;
  onChanged: () => Promise<void>;
  places: Choice;
  project: CommandOutput<"projects.rename">;
  withWorldName: <Item extends Choice["items"][number]>(item: Item) => Item;
}

/** Everything the user can do with a project. */
export const projectActions = ({
  characters,
  onChanged,
  places,
  project: { id, name },
  withWorldName,
}: ProjectActionsOptions) => {
  const chooseCharacters: MenuAction = {
    dialog: (control) => (
      <FormDialog
        control={control}
        description="The episodes of this project can use these. An episode that already has a character keeps it."
        title="Choose characters"
      >
        {(finish) => (
          <ChooseForm
            items={characters.items.map(withWorldName)}
            chosenIds={characters.chosenIds}
            emptyText="There are no characters yet. Add them on the Characters page."
            onSubmit={async (characterIds) => {
              const input = { characterIds, id };
              const result = await window.storypilot.run("projects.chooseCharacters", input);
              await onChanged();
              return finish(problemOf(result));
            }}
            source={CHARACTERS}
          />
        )}
      </FormDialog>
    ),
    label: "Characters",
  };

  const choosePlaces: MenuAction = {
    dialog: (control) => (
      <FormDialog
        control={control}
        description="The episodes of this project can use these. An episode that already has a place keeps it."
        title="Choose places"
      >
        {(finish) => (
          <ChooseForm
            chosenIds={places.chosenIds}
            emptyText="There are no places yet. Approve a script, or add them on the Places page."
            items={places.items.map(withWorldName)}
            onSubmit={async (placeIds) => {
              const result = await window.storypilot.run("projects.choosePlaces", { id, placeIds });
              await onChanged();
              return finish(problemOf(result));
            }}
            source={PLACES}
          />
        )}
      </FormDialog>
    ),
    label: "Places",
  };

  const chooseChannels: MenuAction = {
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
  };

  const rename: MenuAction = {
    dialog: (control) => (
      <RenameDialog
        control={control}
        description="Only the name changes."
        label="Name"
        maxLength={MAX_PROJECT_NAME_LENGTH}
        name={name}
        onRename={async (nextName) => {
          const result = await window.storypilot.run("projects.rename", { id, name: nextName });
          await onChanged();
          return problemOf(result);
        }}
        title="Rename project"
      />
    ),
    label: "Rename",
  };

  const remove: MenuAction = {
    dialog: (control) => (
      <DeleteDialog
        control={control}
        description="You cannot undo this."
        name={name}
        onDelete={async () => {
          const result = await window.storypilot.run("projects.delete", { id });
          await onChanged();
          return problemOf(result);
        }}
      />
    ),
    isDestructive: true,
    label: "Delete",
  };

  return { chooseCharacters, chooseChannels, choosePlaces, remove, rename };
};
