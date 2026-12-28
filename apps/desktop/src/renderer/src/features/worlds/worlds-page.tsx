import { useRouter } from "@tanstack/react-router";
import { FormDialogButton } from "@/components/form-dialog-button";
import { ChromeStatus } from "@/features/chrome-work/chrome-status";
import { useChromeWork, type ChromeWork } from "@/features/chrome-work/use-chrome-work";
import { PageHeader } from "@/layout/page-header";
import { problemOf } from "@/lib/command-result";
import { WORLDS_SECTION } from "@/sections";
import { useWorlds } from "./use-worlds";
import { WorldCard } from "./world-card";
import { WorldForm } from "./world-form";

const NewWorld = ({ onChanged }: { onChanged: () => Promise<void> }) => (
  <FormDialogButton
    buttonText="New world"
    description="How everything in its stories is drawn. Add its kinds of character afterwards."
    title="New world"
  >
    {(finish) => (
      <WorldForm
        firstText={{ background: "", face: "", name: "", style: "" }}
        onSubmit={async (world) => {
          const result = await window.storypilot.run("worlds.create", world);
          await onChanged();
          return finish(problemOf(result));
        }}
        submitText="Create world"
      />
    )}
  </FormDialogButton>
);

export const WorldsPage = ({ savedWork }: { savedWork: ChromeWork }) => {
  const router = useRouter();
  const reload = (): Promise<void> => router.invalidate();
  const { isBusy, work } = useChromeWork(savedWork);
  const worlds = useWorlds();
  // What the user made comes first, so a new world is not below the ones of the app.
  const ordered = [
    ...worlds.filter(({ isBuiltIn }) => !isBuiltIn),
    ...worlds.filter(({ isBuiltIn }) => isBuiltIn),
  ];

  return (
    <>
      <PageHeader
        action={<NewWorld onChanged={reload} />}
        summary={WORLDS_SECTION.summary}
        title={WORLDS_SECTION.title}
      />
      <div className="space-y-4">
        <ChromeStatus work={work} />
        {ordered.map((world) => (
          <WorldCard isBusy={isBusy} key={world.id} onChanged={reload} world={world} />
        ))}
      </div>
    </>
  );
};
