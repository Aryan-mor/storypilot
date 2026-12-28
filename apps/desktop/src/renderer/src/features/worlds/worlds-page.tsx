import { useRouter } from "@tanstack/react-router";
import { FormDialogButton } from "@/components/form-dialog-button";
import { PageHeader } from "@/layout/page-header";
import { problemOf } from "@/lib/command-result";
import { WORLDS_SECTION } from "@/sections";
import { useWorlds } from "./use-worlds";
import { useOpenWorld, useWorldActions } from "./world-actions";
import { WorldCard } from "./world-card";
import { WorldForm } from "./world-form";

const NewWorld = () => {
  const router = useRouter();
  const openWorld = useOpenWorld();
  return (
    <FormDialogButton
      buttonText="New world"
      description="Pictures says whether everything is drawn or looks photographed. The art style says how, within that. Add its kinds of character afterwards."
      title="New world"
    >
      {(finish) => (
        <WorldForm
          firstText={{ background: "", face: "", name: "", style: "" }}
          onSubmit={async (world) => {
            const result = await window.storypilot.run("worlds.create", world);
            if (result.ok) {
              await openWorld(result.value.id);
            } else {
              await router.invalidate();
            }
            return finish(problemOf(result));
          }}
          submitText="Create world"
        />
      )}
    </FormDialogButton>
  );
};

export const WorldsPage = () => {
  const worlds = useWorlds();
  const actionsOf = useWorldActions();
  // What the user made comes first, so a new world is not below the ones of the app.
  const ordered = [
    ...worlds.filter(({ isBuiltIn }) => !isBuiltIn),
    ...worlds.filter(({ isBuiltIn }) => isBuiltIn),
  ];

  return (
    <>
      <PageHeader
        action={<NewWorld />}
        summary={WORLDS_SECTION.summary}
        title={WORLDS_SECTION.title}
      />
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-4">
        {ordered.map((world) => (
          <WorldCard actions={actionsOf(world)} key={world.id} world={world} />
        ))}
      </ul>
    </>
  );
};
