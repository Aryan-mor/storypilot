import { useRouter } from "@tanstack/react-router";
import { EmptyState } from "@/components/empty-state";
import { FormDialogButton } from "@/components/form-dialog-button";
import { ItemList } from "@/components/item-list";
import { NameForm } from "@/components/name-form";
import { PageHeader } from "@/layout/page-header";
import { problemOf } from "@/lib/command-result";
import { PROJECTS } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import { MAX_PROJECT_NAME_LENGTH } from "@packages/core/projects/project-limits";
import { ProjectRow } from "./project-row";

interface ProjectsPageProps {
  characters: CommandOutput<"characters.list">;
  places: CommandOutput<"places.list">;
  projects: CommandOutput<"projects.list">;
}

export const ProjectsPage = ({ characters, places, projects }: ProjectsPageProps) => {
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
        <EmptyState action={newProject}>No projects yet.</EmptyState>
      ) : (
        <ItemList>
          {projects.map((project) => (
            <ProjectRow
              characters={characters}
              key={project.id}
              onChanged={reload}
              places={places}
              project={project}
            />
          ))}
        </ItemList>
      )}
    </>
  );
};
