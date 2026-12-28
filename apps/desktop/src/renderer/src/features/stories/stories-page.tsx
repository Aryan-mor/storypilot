import { Link, useRouter } from "@tanstack/react-router";
import { EmptyState } from "@/components/empty-state";
import { ItemList, ItemRow } from "@/components/item-list";
import { useWorldName } from "@/features/worlds/use-worlds";
import { useWorldFilter, WorldFilter } from "@/features/worlds/world-filter";
import { PageHeader } from "@/layout/page-header";
import { PROJECTS, STORIES } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import { Button } from "@packages/ui/components/button";
import { NewStory } from "./new-story";
import { StoryActions } from "./story-actions";

interface StoriesPageProps {
  projects: CommandOutput<"projects.list">;
  stories: CommandOutput<"stories.list">;
}

export const StoriesPage = ({ projects, stories }: StoriesPageProps) => {
  const worldName = useWorldName();
  const router = useRouter();
  const reload = (): Promise<void> => router.invalidate();
  const projectNames = new Map(projects.map(({ id, name }) => [id, name]));
  const [firstProject] = projects;
  const isEmpty = stories.length === 0;
  const { filter, firstWorld, setFilter, shown } = useWorldFilter(stories);

  const newStory = firstProject ? (
    <NewStory
      firstProject={firstProject}
      firstWorld={firstWorld}
      onChanged={reload}
      projects={projects}
    />
  ) : (
    <Button asChild size="sm">
      <Link to={`/${PROJECTS.slug}`}>Create a project</Link>
    </Button>
  );

  return (
    <>
      <PageHeader
        action={isEmpty ? null : newStory}
        summary={STORIES.summary}
        title={STORIES.title}
      />
      {isEmpty ? (
        <EmptyState action={newStory}>
          {firstProject ? "No stories yet." : "No stories yet. A story belongs to a project."}
        </EmptyState>
      ) : (
        <div className="space-y-4">
          <WorldFilter onChange={setFilter} value={filter} />
          {shown.length === 0 ? (
            <EmptyState action={newStory}>No stories in this world yet.</EmptyState>
          ) : (
            <ItemList>
              {shown.map((story) => (
                <ItemRow
                  actions={<StoryActions onChanged={reload} story={story} />}
                  detail={`${projectNames.get(story.projectId) ?? ""} · ${worldName(story.world)}`}
                  key={story.id}
                  title={story.title}
                  to={`/${STORIES.slug}/${story.id}`}
                />
              ))}
            </ItemList>
          )}
        </div>
      )}
    </>
  );
};
