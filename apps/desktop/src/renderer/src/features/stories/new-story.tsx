import { useState } from "react";
import { FormDialogButton } from "@/components/form-dialog-button";
import { NameForm } from "@/components/name-form";
import { OptionField } from "@/components/option-field";
import { WorldChoice } from "@/features/worlds/world-choice";
import { problemOf } from "@/lib/command-result";
import type { CommandOutput } from "@packages/core/commands";
import { MAX_STORY_TITLE_LENGTH } from "@packages/core/stories/story-limits";
import type { WorldId } from "@packages/db/worlds/worlds";

type Project = CommandOutput<"projects.list">[number];

interface NewStoryProps {
  firstProject: Project;
  firstWorld: WorldId;
  onChanged: () => Promise<void>;
  projects: readonly Project[];
}

export const NewStory = ({ firstProject, firstWorld, onChanged, projects }: NewStoryProps) => {
  const [chosenId, setChosenId] = useState(firstProject.id);
  // The chosen project can be deleted by an agent while this page is open.
  const project = projects.find(({ id }) => id === chosenId) ?? firstProject;

  const create = async (title: string, world: WorldId): Promise<string> => {
    const input = { projectId: project.id, title, world };
    const result = await window.storypilot.run("stories.create", input);
    await onChanged();
    return problemOf(result);
  };

  return (
    <FormDialogButton
      buttonText="New story"
      description="It starts with its first episode."
      title="New story"
    >
      {(finish) => (
        <div className="space-y-4">
          <OptionField
            label="Project"
            onChange={setChosenId}
            options={projects.map(({ id }) => id)}
            titleOf={(option) => projects.find(({ id }) => id === option)?.name ?? ""}
            value={project.id}
          />
          <WorldChoice firstWorld={firstWorld}>
            {(world) => (
              <NameForm
                label="Title"
                maxLength={MAX_STORY_TITLE_LENGTH}
                onSubmit={async (title) => finish(await create(title, world))}
                submitText="Create story"
              />
            )}
          </WorldChoice>
        </div>
      )}
    </FormDialogButton>
  );
};
