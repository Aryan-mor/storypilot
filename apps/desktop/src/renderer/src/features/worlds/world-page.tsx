import { useRouter } from "@tanstack/react-router";
import { ActionMenu } from "@/components/action-menu";
import { BackLink } from "@/components/back-link";
import { FormDialogButton } from "@/components/form-dialog-button";
import { TextForm } from "@/components/text-form";
import { ChromeStatus } from "@/features/chrome-work/chrome-status";
import { useChromeWork, type ChromeWork } from "@/features/chrome-work/use-chrome-work";
import { NotFoundPage } from "@/layout/not-found-page";
import { PageHeader } from "@/layout/page-header";
import { problemOf } from "@/lib/command-result";
import { WORLDS_SECTION } from "@/sections";
import { Details } from "./details";
import { KindTile } from "./kind-tile";
import { useWorlds, type WorldView } from "./use-worlds";
import { cloneDialog, useOpenWorld, useWorldActions } from "./world-actions";
import { worldSummary } from "./world-card";
import { KIND_FIELDS } from "./world-fields";

const AddKind = ({ world }: { world: WorldView }) => {
  const router = useRouter();
  return (
    <FormDialogButton
      buttonText="Add kind"
      description="A kind of character in this world, such as woman, man or elf. Its outfit picture comes next."
      title={`New kind in ${world.name}`}
    >
      {(finish) => (
        <TextForm
          fields={KIND_FIELDS}
          firstText={{ body: "", clothes: "", firstDescription: "", name: "" }}
          onSubmit={async (text) => {
            const input = { ...text, worldId: world.id };
            const result = await window.storypilot.run("worlds.addKind", input);
            await router.invalidate();
            return finish(problemOf(result));
          }}
          submitText="Add kind"
        />
      )}
    </FormDialogButton>
  );
};

interface WorldPageProps {
  savedWork: ChromeWork;
  worldId: string;
}

/** Everything about one world. */
export const WorldPage = ({ savedWork, worldId }: WorldPageProps) => {
  const router = useRouter();
  const reload = (): Promise<void> => router.invalidate();
  const { isBusy, work } = useChromeWork(savedWork);
  const world = useWorlds().find(({ id }) => id === worldId);
  const actionsOf = useWorldActions();
  const openWorld = useOpenWorld();

  if (!world) {
    return <NotFoundPage />;
  }
  const { background, face, id, isBuiltIn, kinds, name, style } = world;

  return (
    <>
      <BackLink to={`/${WORLDS_SECTION.slug}`}>All worlds</BackLink>
      <PageHeader
        action={
          <div className="flex items-center gap-1">
            {isBuiltIn ? (
              <FormDialogButton buttonText="Clone" {...cloneDialog(world, openWorld)} />
            ) : (
              <>
                <AddKind world={world} />
                <ActionMenu actions={actionsOf(world)} name={name} />
              </>
            )}
          </div>
        }
        summary={worldSummary(world)}
        title={name}
      />
      <div className="space-y-8">
        <ChromeStatus work={work} />
        <section aria-labelledby="look-heading">
          <h2 className="mb-2 font-medium" id="look-heading">
            Look
          </h2>
          <Details
            entries={[
              ["Art style", style],
              ["Faces", face],
              ["Backgrounds", background],
            ]}
          />
        </section>
        <section aria-labelledby="kinds-heading">
          <h2 className="mb-2 font-medium" id="kinds-heading">
            Kinds
          </h2>
          {kinds.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No kinds yet. Add one, such as woman, man or elf.
            </p>
          ) : (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(24rem,1fr))] gap-4">
              {kinds.map((kind) => (
                <KindTile
                  isBusy={isBusy}
                  isOwn={!isBuiltIn}
                  key={kind.id}
                  kind={kind}
                  onChanged={reload}
                  worldId={id}
                />
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
};
