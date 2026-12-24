import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { NameForm } from "@/components/name-form";
import { OptionField } from "@/components/option-field";
import { problemOf } from "@/lib/command-result";
import { PROJECTS } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import { MAX_STORY_TITLE_LENGTH } from "@packages/core/stories/story-limits";
import { Button } from "@packages/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@packages/ui/components/card";

interface NewStoryCardProps {
  onChanged: () => Promise<void>;
  projects: CommandOutput<"projects.list">;
}

export const NewStoryCard = ({ onChanged, projects }: NewStoryCardProps) => {
  const [chosenId, setChosenId] = useState(projects[0]?.id);
  // The chosen project can be deleted by an agent while this page is open.
  const project = projects.find(({ id }) => id === chosenId) ?? projects[0];

  return (
    <Card>
      <CardHeader>
        <CardTitle>New story</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {project ? (
          <>
            <OptionField
              label="Project"
              onChange={setChosenId}
              options={projects.map(({ id }) => id)}
              titleOf={(option) => projects.find(({ id }) => id === option)?.name ?? ""}
              value={project.id}
            />
            <NameForm
              label="Title"
              maxLength={MAX_STORY_TITLE_LENGTH}
              onSubmit={async (title) => {
                const result = await window.storypilot.run("stories.create", {
                  projectId: project.id,
                  title,
                });
                await onChanged();
                return problemOf(result);
              }}
              submitText="Create story"
            />
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              A story belongs to a project, and there is none yet.
            </p>
            <Button asChild>
              <Link to={`/${PROJECTS.slug}`}>Create a project</Link>
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
};
