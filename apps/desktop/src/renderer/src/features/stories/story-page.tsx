import { useRouter } from "@tanstack/react-router";
import { BackLink } from "@/components/back-link";
import { EpisodeList } from "@/features/episodes/episode-list";
import { PageHeader } from "@/layout/page-header";
import { STORIES } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";

interface StoryPageProps {
  episodes: CommandOutput<"episodes.list">;
  story: CommandOutput<"stories.rename">;
}

export const StoryPage = ({ episodes, story }: StoryPageProps) => {
  const router = useRouter();

  return (
    <>
      <BackLink to={`/${STORIES.slug}`}>All stories</BackLink>
      <PageHeader
        summary="Each episode has its own script and pictures. All of them share the characters of the story."
        title={story.title}
      />
      <EpisodeList
        episodes={episodes}
        onChanged={() => router.invalidate()}
        onCreated={(episodeId) =>
          router.navigate({
            params: { episodeId, storyId: story.id },
            to: "/stories/$storyId/episodes/$episodeId",
          })
        }
        storyId={story.id}
      />
    </>
  );
};
