import { Link, useRouter } from "@tanstack/react-router";
import { Clapperboard } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { FilterSelect } from "@/components/filter-select";
import { Gallery } from "@/components/gallery";
import { SearchField } from "@/components/search-field";
import { Toolbar } from "@/components/toolbar";
import { useWorldFilter, WorldFilter } from "@/features/worlds/world-filter";
import { PageHeader } from "@/layout/page-header";
import { countText } from "@/lib/count-text";
import { matchesSearch } from "@/lib/matches-search";
import { useKeptState } from "@/lib/use-kept-state";
import { PROJECTS, STORIES } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import { Button } from "@packages/ui/components/button";
import { NewStory } from "./new-story";
import { StoryCard } from "./story-card";

const ALL_PROJECTS = "all";

interface StoriesPageProps {
  projects: CommandOutput<"projects.list">;
  stories: CommandOutput<"stories.list">;
}

export const StoriesPage = ({ projects, stories }: StoriesPageProps) => {
  const router = useRouter();
  const reload = (): Promise<void> => router.invalidate();
  const projectNames = new Map<string, string>(projects.map(({ id, name }) => [id, name]));
  const [firstProject] = projects;
  const isEmpty = stories.length === 0;
  const { filter, firstWorld, setFilter, shown } = useWorldFilter("stories", stories);
  const [search, setSearch] = useKeptState("stories.search", "");
  const [chosenProject, setProject] = useKeptState("stories.project", ALL_PROJECTS);
  // A project that was deleted since then is not chosen any more.
  const project = projectNames.has(chosenProject) ? chosenProject : ALL_PROJECTS;
  const found = shown.filter(
    ({ projectId, title }) =>
      matchesSearch(title, search) && (project === ALL_PROJECTS || projectId === project),
  );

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
        <EmptyState action={newStory} icon={Clapperboard}>
          {firstProject ? "No stories yet." : "No stories yet. A story belongs to a project."}
        </EmptyState>
      ) : (
        <div className="space-y-5">
          <Toolbar count={countText(found.length, "story", "stories")}>
            <SearchField label="Search by title" onChange={setSearch} value={search} />
            <FilterSelect
              label="Project"
              onChange={setProject}
              options={[
                { title: "All projects", value: ALL_PROJECTS },
                ...projects.map(({ id, name }) => ({ title: name, value: id })),
              ]}
              value={project}
            />
            <WorldFilter onChange={setFilter} value={filter} />
          </Toolbar>
          {found.length === 0 ? (
            <EmptyState action={newStory} icon={Clapperboard}>
              {shown.length === 0
                ? "No stories in this world yet."
                : "No story matches. Change the search or the filters."}
            </EmptyState>
          ) : null}
          <Gallery size="large">
            {found.map((story) => (
              <StoryCard
                key={story.id}
                onChanged={reload}
                projectName={projectNames.get(story.projectId) ?? ""}
                story={story}
              />
            ))}
          </Gallery>
        </div>
      )}
    </>
  );
};
