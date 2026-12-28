import { useNavigate, useRouter } from "@tanstack/react-router";
import type { MenuAction } from "@/components/action-menu";
import { ConfirmForm } from "@/components/confirm-form";
import { DeleteDialog } from "@/components/delete-dialog";
import { FormDialog } from "@/components/form-dialog";
import { problemOf } from "@/lib/command-result";
import { WORLDS_SECTION } from "@/sections";
import type { WorldId } from "@packages/db/worlds/worlds";
import type { WorldView } from "./use-worlds";
import { WorldForm } from "./world-form";

export const WORLD_PATH = "/worlds/$worldId";

/** What the dialog that copies a world says. The copy gets a free name. */
export const cloneDialog = (
  { id, isBuiltIn, name }: WorldView,
  onCloned: (id: WorldId) => Promise<void>,
) => ({
  children: (finish: (problem: string) => string) => (
    <ConfirmForm
      buttonText="Clone"
      onSubmit={async () => {
        const result = await window.storypilot.run("worlds.clone", { id });
        if (result.ok) {
          await onCloned(result.value.id);
        }
        return finish(problemOf(result));
      }}
    />
  ),
  description: isBuiltIn
    ? "A world of your own that starts from its words and pictures, which you can change. Its results can differ a little."
    : "A world of your own with the same words, kinds and outfit pictures, which you can change.",
  title: `Clone ${name}`,
});

/** Opens a new world or a copy, so that the user can go on with it. */
export const useOpenWorld = (): ((id: WorldId) => Promise<void>) => {
  const navigate = useNavigate();
  const router = useRouter();
  return async (worldId) => {
    // First, so that the page finds the new world.
    await router.invalidate();
    await navigate({ params: { worldId }, to: WORLD_PATH });
  };
};

/** Everything the user can do with a world. Those of the app can only be copied. */
export const useWorldActions = (): ((world: WorldView) => MenuAction[]) => {
  const navigate = useNavigate();
  const router = useRouter();
  const openWorld = useOpenWorld();

  return (world) => {
    const { background, face, id, isBuiltIn, medium, name, style } = world;
    const clone: MenuAction = {
      dialog: (control) => <FormDialog control={control} {...cloneDialog(world, openWorld)} />,
      label: "Clone",
    };
    if (isBuiltIn) {
      return [clone];
    }
    return [
      clone,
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
                  await router.invalidate();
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
              if (result.ok) {
                // Away from its own page, before the world is gone from what the page reads.
                await navigate({ to: `/${WORLDS_SECTION.slug}` });
              }
              await router.invalidate();
              return problemOf(result);
            }}
          />
        ),
        isDestructive: true,
        label: "Delete",
      },
    ];
  };
};
