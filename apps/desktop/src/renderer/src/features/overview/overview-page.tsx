import { Link, useRouter } from "@tanstack/react-router";
import { Clapperboard } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Gallery } from "@/components/gallery";
import { StoryCard } from "@/features/stories/story-card";
import { PageHeader } from "@/layout/page-header";
import { CHARACTERS, PLACES, PROJECTS, STORIES } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import { Button } from "@packages/ui/components/button";
import { LibraryCounts } from "./library-counts";
import { STAGES } from "./stages";

const SHOWN_STORIES = 4;

interface OverviewPageProps {
  characters: CommandOutput<"characters.list">;
  places: CommandOutput<"places.list">;
  projects: CommandOutput<"projects.list">;
  stories: CommandOutput<"stories.list">;
}

export const OverviewPage = ({ characters, places, projects, stories }: OverviewPageProps) => {
  const router = useRouter();
  const projectNames = new Map<string, string>(projects.map(({ id, name }) => [id, name]));

  return (
    <>
      <PageHeader
        summary="Every episode will go through these steps. You approve each one, or let it run on its own."
        title="From idea to video"
      />
      <div className="space-y-8">
        <LibraryCounts
          counts={[
            { count: projects.length, section: PROJECTS },
            { count: stories.length, section: STORIES },
            { count: characters.length, section: CHARACTERS },
            { count: places.length, section: PLACES },
          ]}
        />
        <section aria-labelledby="recent-heading" className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold" id="recent-heading">
              Latest stories
            </h2>
            <Button asChild size="sm" variant="ghost">
              <Link to={`/${STORIES.slug}`}>All stories</Link>
            </Button>
          </div>
          {stories.length === 0 ? (
            <EmptyState
              action={
                <Button asChild size="sm">
                  <Link to={`/${STORIES.slug}`}>Go to {STORIES.title}</Link>
                </Button>
              }
              icon={Clapperboard}
            >
              No stories yet.
            </EmptyState>
          ) : (
            <Gallery size="large">
              {stories.slice(0, SHOWN_STORIES).map((story) => (
                <StoryCard
                  key={story.id}
                  onChanged={() => router.invalidate()}
                  projectName={projectNames.get(story.projectId) ?? ""}
                  story={story}
                />
              ))}
            </Gallery>
          )}
        </section>
        <section aria-labelledby="steps-heading" className="space-y-3">
          <h2 className="text-lg font-semibold" id="steps-heading">
            Steps of an episode
          </h2>
          <ol className="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-3">
            {STAGES.map((stage, index) => (
              <li
                className="flex gap-3 rounded-xl border bg-card p-3 shadow-panel"
                key={stage.title}
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                  <stage.icon aria-hidden className="size-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-medium">
                    {index + 1}. {stage.title}
                  </h3>
                  <p className="text-xs text-pretty text-muted-foreground">{stage.description}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  );
};
