import { useState, type ReactNode } from "react";
import { ConfirmForm } from "@/components/confirm-form";
import { FormDialogButton } from "@/components/form-dialog-button";
import { ProblemText } from "@/components/problem-text";
import { problemOf } from "@/lib/command-result";
import type { Problem } from "@packages/core/problem";
import { Button } from "@packages/ui/components/button";
import type { EpisodePost } from "../../../../shared/publish";
import { PLATFORM_TITLES, stateText } from "./post-labels";

interface PostRowProps {
  /** What stands above the channel, on a page with more than one episode. */
  heading?: ReactNode;
  /** The key of the video that the episode has now. */
  videoKey?: string | undefined;
  onChanged: () => Promise<void>;
  post: EpisodePost;
}

export const PostRow = ({ heading, onChanged, post, videoKey }: PostRowProps) => {
  const [problem, setProblem] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const { channelId, episodeId, language, link, name, platform, postId, state } = post;
  const key = { channelId, episodeId, language };
  const canTakeBack = state === "draft" || (state === "waiting" && post.time > new Date());
  const needsLook = state === "failed" || state === "missing";
  const isOld = state === "waiting" && videoKey !== undefined && videoKey !== post.videoKey;

  const run = async (work: () => Promise<Problem | { ok: true }>): Promise<string> => {
    setIsBusy(true);
    const nextProblem = problemOf(await work());
    setIsBusy(false);
    setProblem(nextProblem);
    await onChanged();
    return nextProblem;
  };

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 p-4">
      <div className="min-w-0 flex-1 basis-60 space-y-0.5">
        {heading}
        <p className="text-sm font-medium">
          <bdi>{name}</bdi>
          <span className="font-normal text-muted-foreground"> · {PLATFORM_TITLES[platform]}</span>
        </p>
        <p className="text-sm text-muted-foreground">{stateText(post)}</p>
        {post.problem ? <p className="text-sm break-words">{post.problem}</p> : null}
        {isOld ? (
          <p className="text-sm font-medium">
            This post has an older video. Take it back to replace it.
          </p>
        ) : null}
        <ProblemText problem={problem} />
      </div>
      <div className="flex flex-wrap gap-2">
        {link ? (
          <Button
            onClick={() => {
              void run(() => window.storypilot.publish.openPost({ ...key, where: "platform" }));
            }}
            size="sm"
            variant="outline"
          >
            Open post
          </Button>
        ) : null}
        {postId && state !== "missing" && state !== "removed" ? (
          <Button
            onClick={() => {
              void run(() => window.storypilot.publish.openPost({ ...key, where: "postiz" }));
            }}
            size="sm"
            variant="ghost"
          >
            Open in Postiz
          </Button>
        ) : null}
        {canTakeBack ? (
          <Button
            disabled={isBusy}
            onClick={() => {
              void run(() => window.storypilot.publish.takeBack(key));
            }}
            size="sm"
            variant="outline"
          >
            Take back
          </Button>
        ) : null}
        {needsLook ? (
          <FormDialogButton
            buttonText="It is not online"
            description={`Look at ${name} first. If the video is there and you schedule it again, it is posted twice.`}
            title="Is the video really not online?"
            variant="outline"
          >
            {(finish) => (
              <ConfirmForm
                buttonText="It is not online"
                onSubmit={async () =>
                  finish(await run(() => window.storypilot.publish.forget(key)))
                }
              />
            )}
          </FormDialogButton>
        ) : null}
      </div>
    </li>
  );
};
