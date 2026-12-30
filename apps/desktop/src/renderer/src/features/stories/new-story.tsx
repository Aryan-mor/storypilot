import { useState } from "react";
import { Field } from "@/components/field";
import { FormDialogButton } from "@/components/form-dialog-button";
import { OptionField } from "@/components/option-field";
import { ProblemText } from "@/components/problem-text";
import { WorldChoice } from "@/features/worlds/world-choice";
import { problemOf } from "@/lib/command-result";
import { useSaving } from "@/lib/use-saving";
import type { CommandOutput } from "@packages/core/commands";
import { MAX_STORY_TITLE_LENGTH } from "@packages/core/stories/story-limits";
import type { WorldId } from "@packages/db/worlds/worlds";
import { Button } from "@packages/ui/components/button";
import { Input } from "@packages/ui/components/input";
import { defaultLanguageChoice, LanguageFields, type LanguageChoice } from "./language-fields";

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
              <NewStoryForm
                onSubmit={async (title, languages) => {
                  if (languages.originalLanguage === "") {
                    return "Choose the original language";
                  }
                  const result = await window.storypilot.run("stories.create", {
                    languages: languages.languages,
                    originalLanguage: languages.originalLanguage,
                    projectId: project.id,
                    title,
                    world,
                  });
                  await onChanged();
                  return finish(problemOf(result));
                }}
              />
            )}
          </WorldChoice>
        </div>
      )}
    </FormDialogButton>
  );
};

const NewStoryForm = ({
  onSubmit,
}: {
  onSubmit: (title: string, languages: LanguageChoice) => Promise<string>;
}) => {
  const [title, setTitle] = useState("");
  const [languages, setLanguages] = useState(defaultLanguageChoice);
  const { isSaving, problem, submit } = useSaving(() => onSubmit(title, languages));

  return (
    <form className="space-y-4" onSubmit={submit}>
      <Field label="Title">
        {({ id }) => (
          <Input
            dir="auto"
            id={id}
            maxLength={MAX_STORY_TITLE_LENGTH}
            onChange={(event) => {
              setTitle(event.target.value);
            }}
            value={title}
          />
        )}
      </Field>
      <LanguageFields onChange={setLanguages} value={languages} />
      <ProblemText problem={problem} />
      <Button disabled={isSaving || title.trim() === ""} type="submit">
        Create story
      </Button>
    </form>
  );
};
