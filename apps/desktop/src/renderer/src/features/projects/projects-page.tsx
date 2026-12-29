import { useRouter } from "@tanstack/react-router";
import { FolderKanban } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { FormDialogButton } from "@/components/form-dialog-button";
import { NameForm } from "@/components/name-form";
import { PageHeader } from "@/layout/page-header";
import { problemOf } from "@/lib/command-result";
import { PROJECTS } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import { MAX_PROJECT_NAME_LENGTH } from "@packages/core/projects/project-limits";
import { ProjectCard } from "./project-card";

interface ProjectsPageProps {
  characters: CommandOutput<"characters.list">;
  places: CommandOutput<"places.list">;
  projects: CommandOutput<"projects.list">;
  stories: CommandOutput<"stories.list">;
}

export const ProjectsPage = ({ characters, places, projects, stories }: ProjectsPageProps) => {
  const router = useRouter();
  const reload = (): Promise<void> => router.invalidate();
  const isEmpty = projects.length === 0;

  const create = async (name: string): Promise<string> => {
    const result = await window.storypilot.run("projects.create", { name });
    await reload();
    return problemOf(result);
  };

  const newProject = (
    <FormDialogButton
      buttonText="New project"
      description="You can choose its characters and places afterwards."
      title="New project"
    >
      {(finish) => (
        <NameForm
          label="Name"
          maxLength={MAX_PROJECT_NAME_LENGTH}
          onSubmit={async (name) => finish(await create(name))}
          submitText="Create project"
        />
      )}
    </FormDialogButton>
  );

  return (
    <>
      <PageHeader
        action={isEmpty ? null : newProject}
        summary={PROJECTS.summary}
        title={PROJECTS.title}
      />
      {isEmpty ? (
        <EmptyState action={newProject} icon={FolderKanban}>
          No projects yet.
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] gap-4">
          {projects.map((project) => (
            <ProjectCard
              characters={characters}
              key={project.id}
              onChanged={reload}
              places={places}
              project={project}
              stories={stories}
            />
          ))}
        </ul>
      )}
    </>
  );
};
