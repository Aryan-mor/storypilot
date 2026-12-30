import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { FormDialogButton } from "@/components/form-dialog-button";
import { JobRunning } from "@/components/job-progress";
import { ProblemText } from "@/components/problem-text";
import { StickyActions } from "@/components/sticky-actions";
import { TextForm } from "@/components/text-form";
import { problemOf } from "@/lib/command-result";
import { ACCOUNTS, PROJECTS } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import type { EpisodeCoverView } from "@packages/core/episode-covers/episode-cover-commands";
import {
  MAX_CAPTION_LENGTH,
  MAX_HASHTAGS,
  MAX_NOTES_LENGTH,
  MIN_HASHTAGS,
  postContent,
  toHashtags,
} from "@packages/core/publish/publish-limits";
import { Button } from "@packages/ui/components/button";
import type { PublishJob, PublishView } from "../../../../shared/publish";
import type { VideoState } from "../../../../shared/video";
import { useChannelChoices, type ChannelChoice } from "./channel-choices";
import { ChannelRow } from "./channel-row";
import { CoverPicker } from "./cover-picker";
import { PostRow } from "./post-row";
import { TextFields } from "./text-fields";
import { useDraftText, type DraftText } from "./use-draft-text";
import { usePublishJob } from "./use-publish-job";
import { useRefreshed } from "./use-refreshed";

const NOTE_FIELDS = [
  { isLong: true, label: "What should change?", maxLength: MAX_NOTES_LENGTH, name: "notes" },
] as const;

const STEP_TEXT = {
  checking: "Checking with Postiz.",
  sending: "Scheduling the posts.",
  uploading: "Uploading the video to Postiz.",
} as const;

const isComplete = ({ caption, hashtags, title }: DraftText): boolean => {
  const tags = toHashtags(hashtags);
  return (
    title.trim() !== "" &&
    caption.trim() !== "" &&
    tags.length >= MIN_HASHTAGS &&
    tags.length <= MAX_HASHTAGS &&
    postContent(caption, tags).length <= MAX_CAPTION_LENGTH
  );
};

const missingOf = ({ channels, isConnected }: PublishView, video: VideoState["video"]) => [
  ...(video?.isCurrent ? [] : [{ text: "Make a current video, on the Video tab.", to: null }]),
  ...(isConnected ? [] : [{ text: "Connect Postiz.", to: ACCOUNTS }]),
  ...(channels.length > 0
    ? []
    : [{ text: "Choose the channels of the project, in its ⋯ menu.", to: PROJECTS }]),
];

const jobProblem = (job: PublishJob, episodeId: string): string =>
  job.state === "failed" && job.episodeId === episodeId ? job.problem : "";

interface PublishPanelProps {
  /** The approved cover takes this slider's place, when there is one. */
  cover: EpisodeCoverView | undefined;
  episodeId: string;
  /** Another job of Chrome, such as writing, runs. */
  isBusy: boolean;
  /** The tab is in view, which is when Postiz is asked. */
  isOpen: boolean;
  language: "en" | "fa";
  onChanged: () => Promise<void>;
  saved: PublishView;
  savedText: CommandOutput<"publish.getText">;
  video: VideoState["video"];
}

export const PublishPanel = ({
  cover,
  episodeId,
  isBusy,
  isOpen,
  language,
  onChanged,
  saved,
  savedText,
  video,
}: PublishPanelProps) => {
  const job = usePublishJob(episodeId, saved.job);
  const { isAsking, refresh, refreshed } = useRefreshed(isOpen, episodeId, onChanged);
  const text = useDraftText(episodeId, savedText, onChanged, language);
  const [problem, setProblem] = useState("");
  const taken = new Set(
    saved.posts
      .filter(({ state }) => state !== "removed" && state !== "unsent")
      .map(({ channelId }) => channelId),
  );
  const { choices, setTick, setTime } = useChannelChoices(
    saved.channels.filter(({ channelId }) => !taken.has(channelId)),
    refreshed,
  );
  const chosen = choices.filter(({ isChosen }) => isChosen);
  const missing = missingOf(saved, video);
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const isWorking = job.state === "working";
  const canSend = !isWorking && missing.length === 0 && chosen.length > 0 && isComplete(text.draft);
  const names = chosen.map(({ channel }) => channel.name).join(", ");

  /** This is the approval: it sends exactly what is on the screen. */
  const schedule = async (timeOf: (choice: ChannelChoice) => Date | null): Promise<void> => {
    if (!video) {
      return;
    }
    const { caption, coverMs, hashtags, title } = text.draft;
    const result = await window.storypilot.publish.schedule({
      channels: chosen.map((choice) => ({
        channelId: choice.channel.channelId,
        time: timeOf(choice),
      })),
      coverMs,
      episodeId,
      language,
      text: { caption, hashtags: toHashtags(hashtags), title },
      videoKey: video.key,
    });
    setProblem(problemOf(result));
    await onChanged();
  };

  const write = async (notes?: string): Promise<string> => {
    text.reset();
    const result = await window.storypilot.publish.writeText({ episodeId, language, notes });
    return problemOf(result);
  };

  return (
    <section aria-label="Publish" className="space-y-6">
      <p className="text-sm text-pretty text-muted-foreground">
        Postiz posts the video at the times you pick. Nothing goes out without your click here.
      </p>
      {missing.length > 0 ? (
        <div className="space-y-1 text-sm">
          <p className="font-medium">Before you schedule:</p>
          <ul className="list-disc ps-5">
            {missing.map(({ text: item, to }) => (
              <li key={item}>
                {item}{" "}
                {to ? (
                  <Link className="underline underline-offset-4" to={`/${to.slug}`}>
                    {to.title}
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="me-auto font-medium">Text</h3>
          {savedText ? (
            <FormDialogButton
              buttonText="Write again"
              description="The new text replaces this one."
              isDisabled={isBusy}
              title="Write the text again"
              variant="ghost"
            >
              {(finish) => (
                <TextForm
                  fields={NOTE_FIELDS}
                  firstText={{ notes: "" }}
                  onSubmit={async ({ notes }) => finish(await write(notes))}
                  submitText="Write again"
                />
              )}
            </FormDialogButton>
          ) : (
            <Button
              disabled={isBusy}
              onClick={() => {
                void write().then(setProblem);
              }}
              size="sm"
              variant="outline"
            >
              Write the text
            </Button>
          )}
        </div>
        <TextFields
          draft={text.draft}
          onChange={text.change}
          onDone={() => {
            void text.save();
          }}
        />
        <ProblemText problem={text.problem} />
      </div>

      {/* Loads the whole video, so only while the tab is in view. */}
      {isOpen && video?.isCurrent ? (
        <div className="space-y-2">
          {cover?.approved && cover.cover ? (
            <p className="text-sm text-pretty text-muted-foreground">
              Your approved cover, on the Cover tab, is sent instead of the frame below.
            </p>
          ) : null}
          <CoverPicker
            coverMs={text.draft.coverMs}
            episodeId={episodeId}
            key={video.madeAt}
            language={language}
            onChange={(coverMs) => {
              text.change({ coverMs });
            }}
            onDone={() => {
              void text.save();
            }}
          />
        </div>
      ) : null}

      {saved.posts.length > 0 || saved.isConnected ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="me-auto font-medium">Channels</h3>
            <Button
              disabled={isAsking}
              onClick={() => {
                void refresh();
              }}
              size="sm"
              variant="ghost"
            >
              Refresh
            </Button>
          </div>
          <ProblemText problem={refreshed.problem} />
          {saved.posts.length + choices.length > 0 ? (
            <ul className="divide-y rounded-xl border bg-card shadow-panel">
              {saved.posts.map((post) => (
                <PostRow
                  key={`post-${post.channelId}`}
                  onChanged={onChanged}
                  post={post}
                  videoKey={video?.isCurrent ? video.key : undefined}
                />
              ))}
              {choices.map((choice) => (
                <ChannelRow
                  choice={choice}
                  key={choice.channel.channelId}
                  onTick={(isChosen) => {
                    setTick(choice.channel.channelId, isChosen);
                  }}
                  onTime={(time) => {
                    setTime(choice.channel.channelId, time);
                  }}
                  timeZone={timeZone}
                />
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {isWorking ? (
        <JobRunning
          {...(job.canStop
            ? {
                onStop: () => {
                  void window.storypilot.publish.stop();
                },
              }
            : {})}
          text={
            job.episodeId === episodeId
              ? STEP_TEXT[job.step]
              : "Another episode is being scheduled."
          }
        />
      ) : null}
      <ProblemText problem={problem || jobProblem(job, episodeId)} />
      {choices.length > 0 ? (
        <StickyActions>
          {chosen.length > 0 ? (
            <p className="me-auto text-sm text-muted-foreground">
              To <bdi>{names}</bdi>
            </p>
          ) : null}
          <Button
            disabled={!canSend}
            onClick={() => {
              void schedule(() => null);
            }}
            variant="outline"
          >
            Post now
          </Button>
          <Button
            disabled={!canSend || chosen.some(({ time }) => time === "")}
            onClick={() => {
              void schedule(({ time }) => new Date(time));
            }}
          >
            Schedule
          </Button>
        </StickyActions>
      ) : null}
    </section>
  );
};
