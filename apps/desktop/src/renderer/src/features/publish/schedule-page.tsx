import { Link, useRouter } from "@tanstack/react-router";
import { useCallback } from "react";
import { EmptyState } from "@/components/empty-state";
import { ProblemText } from "@/components/problem-text";
import { PageHeader } from "@/layout/page-header";
import { SCHEDULE, STORIES } from "@/sections";
import { Button } from "@packages/ui/components/button";
import type { PostState, ScheduledPost, ScheduleView } from "../../../../shared/publish";
import { PostRow } from "./post-row";
import { useRefreshed } from "./use-refreshed";

const GROUPS: readonly { states: readonly PostState[]; title: string }[] = [
  { states: ["failed", "missing"], title: "Needs a look" },
  { states: ["sending", "waiting", "draft"], title: "Goes out next" },
  { states: ["posted"], title: "Out" },
  { states: ["removed", "unsent"], title: "Not sent" },
];

const Heading = ({ number, storyId, title, episodeId }: ScheduledPost) => (
  <p className="text-xs text-muted-foreground">
    <Link
      className="underline-offset-4 hover:underline"
      params={{ episodeId, storyId }}
      to="/stories/$storyId/episodes/$episodeId"
    >
      <bdi>{title}</bdi>, episode {number}
    </Link>
  </p>
);

export const SchedulePage = ({ saved: { isConnected, posts } }: { saved: ScheduleView }) => {
  const router = useRouter();
  const reload = useCallback((): Promise<void> => router.invalidate(), [router]);
  const { isAsking, refresh, refreshed } = useRefreshed(true, undefined, reload);
  // The newest first among those that are out.
  const inGroup = (states: readonly PostState[]): ScheduledPost[] => {
    const group = posts.filter(({ state }) => states.includes(state));
    return states.includes("posted") ? group.toReversed() : group;
  };

  return (
    <>
      <PageHeader
        action={
          isConnected ? (
            <Button
              disabled={isAsking}
              onClick={() => {
                void refresh();
              }}
              variant="outline"
            >
              Refresh
            </Button>
          ) : null
        }
        summary={SCHEDULE.summary}
        title={SCHEDULE.title}
      />
      <div className="space-y-6">
        <ProblemText problem={refreshed.problem} />
        {posts.length === 0 ? (
          <EmptyState
            action={
              <Button asChild size="sm" variant="outline">
                <Link to={`/${STORIES.slug}`}>Go to {STORIES.title}</Link>
              </Button>
            }
          >
            Nothing is scheduled yet. Schedule a video on the Publish tab of its episode.
          </EmptyState>
        ) : null}
        {GROUPS.map(({ states, title }) => {
          const group = inGroup(states);
          return group.length === 0 ? null : (
            <section className="space-y-2" key={title}>
              <h2 className="font-medium">{title}</h2>
              <ul className="divide-y rounded-xl border bg-card shadow-panel">
                {group.map((post) => (
                  <PostRow
                    heading={<Heading {...post} />}
                    key={`${post.episodeId} ${post.channelId}`}
                    onChanged={reload}
                    post={post}
                  />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
};
