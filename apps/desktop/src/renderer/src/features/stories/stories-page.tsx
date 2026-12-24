import { Link, useRouter } from "@tanstack/react-router";
import { PlannedCard } from "@/features/planned/planned-card";
import { PageHeader } from "@/layout/page-header";
import { STORIES } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import { Card, CardContent, CardHeader, CardTitle } from "@packages/ui/components/card";
import { NewStoryCard } from "./new-story-card";
import { StoryActions } from "./story-actions";

interface StoriesPageProps {
  projects: CommandOutput<"projects.list">;
  stories: CommandOutput<"stories.list">;
}

export const StoriesPage = ({ projects, stories }: StoriesPageProps) => {
  const router = useRouter();
  const reload = (): Promise<void> => router.invalidate();
  const projectNames = new Map(projects.map(({ id, name }) => [id, name]));

  return (
    <>
      <PageHeader summary={STORIES.summary} title={STORIES.title} />
      <div className="max-w-xl space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Your stories</CardTitle>
          </CardHeader>
          <CardContent>
            {stories.length === 0 ? (
              <p className="text-sm text-muted-foreground">No stories yet.</p>
            ) : (
              <ul className="divide-y">
                {stories.map((story) => (
                  <li className="flex items-center gap-1 py-2" key={story.id}>
                    <div className="min-w-0 flex-1">
                      <Link
                        className="block truncate underline-offset-4 hover:underline"
                        params={{ storyId: story.id }}
                        to="/stories/$storyId"
                      >
                        <bdi>{story.title}</bdi>
                      </Link>
                      <p className="truncate text-sm text-muted-foreground">
                        <bdi>{projectNames.get(story.projectId)}</bdi>
                      </p>
                    </div>
                    <StoryActions onChanged={reload} story={story} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <NewStoryCard onChanged={reload} projects={projects} />
        <PlannedCard plans={STORIES.plans} title="Not built yet. For each story you will also:" />
      </div>
    </>
  );
};
