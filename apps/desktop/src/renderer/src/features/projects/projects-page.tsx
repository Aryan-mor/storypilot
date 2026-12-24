import { useRouter } from "@tanstack/react-router";
import { NameForm } from "@/components/name-form";
import { PlannedCard } from "@/features/planned/planned-card";
import { PageHeader } from "@/layout/page-header";
import { problemOf } from "@/lib/command-result";
import { PROJECTS } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import { MAX_PROJECT_NAME_LENGTH } from "@packages/core/projects/project-limits";
import { Card, CardContent, CardHeader, CardTitle } from "@packages/ui/components/card";
import { ProjectActions } from "./project-actions";

interface ProjectsPageProps {
  projects: CommandOutput<"projects.list">;
}

export const ProjectsPage = ({ projects }: ProjectsPageProps) => {
  const router = useRouter();
  const reload = (): Promise<void> => router.invalidate();

  const create = async (name: string): Promise<string> => {
    const result = await window.storypilot.run("projects.create", { name });
    await reload();
    return problemOf(result);
  };

  return (
    <>
      <PageHeader summary={PROJECTS.summary} title={PROJECTS.title} />
      <div className="max-w-xl space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Your projects</CardTitle>
          </CardHeader>
          <CardContent>
            {projects.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No projects yet. Create the first one.
              </p>
            ) : (
              <ul className="divide-y">
                {projects.map((project) => (
                  <li className="flex items-center gap-1 py-2" key={project.id}>
                    <span className="min-w-0 flex-1 truncate">
                      <bdi>{project.name}</bdi>
                    </span>
                    <ProjectActions onChanged={reload} project={project} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>New project</CardTitle>
          </CardHeader>
          <CardContent>
            <NameForm
              label="Name"
              maxLength={MAX_PROJECT_NAME_LENGTH}
              onSubmit={create}
              submitText="Create project"
            />
          </CardContent>
        </Card>
        <PlannedCard
          plans={PROJECTS.plans}
          title="Not built yet. For each project you will also:"
        />
      </div>
    </>
  );
};
