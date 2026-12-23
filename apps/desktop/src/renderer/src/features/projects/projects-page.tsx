import { useRouter } from "@tanstack/react-router";
import { PlannedCard } from "@/features/planned/planned-card";
import { PageHeader } from "@/layout/page-header";
import { PROJECTS } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import { Card, CardContent, CardHeader, CardTitle } from "@packages/ui/components/card";
import { DeleteProject, RenameProject } from "./project-actions";
import { ProjectNameForm } from "./project-name-form";

interface ProjectsPageProps {
  projects: CommandOutput<"projects.list">;
}

export const ProjectsPage = ({ projects }: ProjectsPageProps) => {
  const router = useRouter();
  const reload = (): Promise<void> => router.invalidate();

  const create = async (name: string): Promise<string> => {
    const result = await window.storypilot.run("projects.create", { name });
    if (!result.ok) {
      return result.problem;
    }
    await reload();
    return "";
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
                    <RenameProject onChanged={reload} project={project} />
                    <DeleteProject onChanged={reload} project={project} />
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
            <ProjectNameForm label="Name" onSubmit={create} submitText="Create project" />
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
