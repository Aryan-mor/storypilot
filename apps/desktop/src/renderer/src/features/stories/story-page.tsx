import { useRouter } from "@tanstack/react-router";
import { Film, Plus } from "lucide-react";
import { useState } from "react";
import { BackLink } from "@/components/back-link";
import { EmptyState } from "@/components/empty-state";
import { ProblemText } from "@/components/problem-text";
import { EpisodeList } from "@/features/episodes/episode-list";
import { StoryLengthForm } from "@/features/stories/story-length-form";
import { useWorldName } from "@/features/worlds/use-worlds";
import { PageHeader } from "@/layout/page-header";
import { problemOf } from "@/lib/command-result";
import { STORIES } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import { Button } from "@packages/ui/components/button";

interface StoryPageProps {
  episodes: CommandOutput<"episodes.list">;
  story: CommandOutput<"stories.rename">;
}

export const StoryPage = ({ episodes, story }: StoryPageProps) => {
  const worldName = useWorldName();
  const router = useRouter();
  const [problem, setProblem] = useState("");
  const reload = (): Promise<void> => router.invalidate();
  const isEmpty = episodes.length === 0;

  const create = async (): Promise<void> => {
    const result = await window.storypilot.run("episodes.create", { storyId: story.id });
    setProblem(problemOf(result));
    await (result.ok
      ? router.navigate({
          params: { episodeId: result.value.id, storyId: story.id },
          to: "/stories/$storyId/episodes/$episodeId",
        })
      : reload());
  };

  const newEpisode = (
    <Button
      onClick={() => {
        void create();
      }}
      size="sm"
    >
      <Plus />
      New episode
    </Button>
  );

  return (
    <>
      <BackLink to={`/${STORIES.slug}`}>All stories</BackLink>
      <PageHeader
        action={isEmpty ? null : newEpisode}
        summary={`World: ${worldName(story.world)}. Episodes aim for ${String(story.minSeconds)} to ${String(story.maxSeconds)} seconds, counting the end card in the maximum. Each episode has its own characters, script and pictures. A new one starts with the characters of the last one.`}
        title={story.title}
      />
      <div className="space-y-4">
        <ProblemText problem={problem} />
        <StoryLengthForm
          key={`${String(story.minSeconds)}-${String(story.maxSeconds)}`}
          onChanged={reload}
          story={story}
        />
        {isEmpty ? (
          <EmptyState action={newEpisode} icon={Film}>
            No episodes yet.
          </EmptyState>
        ) : (
          <EpisodeList episodes={episodes} onChanged={reload} storyId={story.id} />
        )}
      </div>
    </>
  );
};
