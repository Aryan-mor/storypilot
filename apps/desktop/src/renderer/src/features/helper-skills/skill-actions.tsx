import type { MenuAction, RunAction } from "@/components/action-menu";
import { DeleteDialog } from "@/components/delete-dialog";
import { FormDialog } from "@/components/form-dialog";
import { problemOf } from "@/lib/command-result";
import type { CommandOutput } from "@packages/core/commands";
import { SkillBody, useSkill } from "./skill-body";
import { SkillForm } from "./skill-form";

export type SkillView = CommandOutput<"helperSkills.list">[number];

interface UseSkillActionsOptions {
  activeStoryId: string | undefined;
  onChanged: () => Promise<void>;
  onProblem: (problem: string) => void;
}

const EditSkill = ({
  onChanged,
  onSaved,
  slug,
}: {
  onChanged: () => Promise<void>;
  onSaved: (problem: string) => string;
  slug: string;
}) => {
  const { skill } = useSkill(slug);
  if (!skill) {
    return <p className="text-sm text-muted-foreground">Loading…</p>;
  }
  return (
    <SkillForm
      firstCategory={skill.category}
      firstText={{ body: skill.body, description: skill.description, name: skill.name }}
      onSubmit={async (text) => {
        const result = await window.storypilot.run("helperSkills.update", { ...text, slug });
        await onChanged();
        return onSaved(problemOf(result));
      }}
      submitText="Save skill"
    />
  );
};

/** What the user can do with a skill. A built-in one can only be read and switched. */
export const useSkillActions = ({
  activeStoryId,
  onChanged,
  onProblem,
}: UseSkillActionsOptions): ((skill: SkillView) => (MenuAction | RunAction)[]) => {
  return ({ enabledForStory, name, slug, source, storyId }) => {
    const view: MenuAction = {
      dialog: (control) => (
        <FormDialog
          control={control}
          description={
            source === "builtin"
              ? "Comes with StoryPilot and cannot be changed. Switch it off if it does not suit a story."
              : "Your own skill."
          }
          title={name}
        >
          {() => <SkillBody slug={slug} />}
        </FormDialog>
      ),
      label: "View",
    };
    const followAll: RunAction[] =
      activeStoryId !== undefined && storyId === null && enabledForStory !== null
        ? [
            {
              label: "Follow all stories",
              run: () => {
                void window.storypilot
                  .run("helperSkills.setEnabled", {
                    enabled: null,
                    slug,
                    storyId: activeStoryId,
                  })
                  .then(async (result) => {
                    onProblem(problemOf(result));
                    await onChanged();
                  });
              },
            },
          ]
        : [];
    if (source === "builtin") {
      return [view, ...followAll];
    }
    return [
      view,
      ...followAll,
      {
        dialog: (control) => (
          <FormDialog
            control={control}
            description="The prompts and agents use the new text from now on."
            title={`Edit ${name}`}
          >
            {(finish) => <EditSkill onChanged={onChanged} onSaved={finish} slug={slug} />}
          </FormDialog>
        ),
        label: "Edit",
      },
      {
        dialog: (control) => (
          <DeleteDialog
            control={control}
            description="The skill is deleted for good, with its switches."
            name={name}
            onDelete={async () => {
              const result = await window.storypilot.run("helperSkills.delete", { slug });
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
};
