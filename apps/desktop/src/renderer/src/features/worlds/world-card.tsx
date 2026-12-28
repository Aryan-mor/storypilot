import { ActionMenu, type MenuAction } from "@/components/action-menu";
import { DeleteDialog } from "@/components/delete-dialog";
import { FormDialog } from "@/components/form-dialog";
import { FormDialogButton } from "@/components/form-dialog-button";
import { TextForm } from "@/components/text-form";
import { problemOf } from "@/lib/command-result";
import { Card, CardContent } from "@packages/ui/components/card";
import { KindTile } from "./kind-tile";
import type { WorldView } from "./use-worlds";
import { KIND_FIELDS } from "./world-fields";
import { WorldForm } from "./world-form";

interface WorldCardProps {
  isBusy: boolean;
  onChanged: () => Promise<void>;
  world: WorldView;
}

type OwnWorldProps = Omit<WorldCardProps, "isBusy">;

const AddKind = ({ onChanged, world }: OwnWorldProps) => (
  <FormDialogButton
    buttonText="Add kind"
    description="A kind of character in this world, such as woman, man or elf. Its outfit picture comes next."
    title={`New kind in ${world.name}`}
    variant="outline"
  >
    {(finish) => (
      <TextForm
        fields={KIND_FIELDS}
        firstText={{ body: "", clothes: "", firstDescription: "", name: "" }}
        onSubmit={async (text) => {
          const input = { ...text, worldId: world.id };
          const result = await window.storypilot.run("worlds.addKind", input);
          await onChanged();
          return finish(problemOf(result));
        }}
        submitText="Add kind"
      />
    )}
  </FormDialogButton>
);

const worldActions = ({ onChanged, world }: OwnWorldProps): MenuAction[] => {
  const { background, face, id, medium, name, style } = world;
  return [
    {
      dialog: (control) => (
        <FormDialog
          control={control}
          description="After a new style, faces, backgrounds or pictures, everything drawn in this world needs your approval again."
          title={`Edit ${name}`}
        >
          {(finish) => (
            <WorldForm
              firstMedium={medium}
              firstText={{ background, face, name, style }}
              onSubmit={async (text) => {
                const result = await window.storypilot.run("worlds.update", { ...text, id });
                await onChanged();
                return finish(problemOf(result));
              }}
              submitText="Save"
            />
          )}
        </FormDialog>
      ),
      label: "Edit",
    },
    {
      dialog: (control) => (
        <DeleteDialog
          control={control}
          description="You cannot undo this. Its kinds are deleted with it. A world with characters, places or stories cannot be deleted."
          name={name}
          onDelete={async () => {
            const result = await window.storypilot.run("worlds.delete", { id });
            await onChanged();
            return problemOf(result);
          }}
        />
      ),
      isDestructive: true,
      label: "Delete",
    },
  ];
};

export const WorldCard = ({ isBusy, onChanged, world }: WorldCardProps) => {
  const { id, isBuiltIn, kinds, name, style } = world;

  return (
    <Card aria-label={name} className="gap-3 py-4" role="region">
      <div className="flex items-start gap-3 ps-4 pe-2.5">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">
            <bdi className="block truncate text-left">{name}</bdi>
          </h2>
          <p className="line-clamp-2 text-sm text-muted-foreground" dir="auto" title={style}>
            {style}
          </p>
          {isBuiltIn ? (
            <p className="text-xs text-muted-foreground">Comes with StoryPilot</p>
          ) : null}
        </div>
        {isBuiltIn ? null : (
          <div className="flex items-center gap-1">
            <AddKind onChanged={onChanged} world={world} />
            <ActionMenu actions={worldActions({ onChanged, world })} name={name} />
          </div>
        )}
      </div>
      <CardContent className="px-4">
        {kinds.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No kinds yet. Add one, such as woman, man or elf.
          </p>
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-4">
            {kinds.map((kind) => (
              <KindTile
                isBusy={isBusy}
                isOwn={!isBuiltIn}
                key={kind.id}
                kind={kind}
                onChanged={onChanged}
                worldId={id}
              />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
};
