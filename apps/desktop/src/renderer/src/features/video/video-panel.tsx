import { useState } from "react";
import { JobRunning } from "@/components/job-progress";
import { ProblemText } from "@/components/problem-text";
import { problemOf } from "@/lib/command-result";
import type { Problem } from "@packages/core/problem";
import type { Language } from "@packages/db/episodes/languages";
import { Button } from "@packages/ui/components/button";
import type { VideoJob, VideoState } from "../../../../shared/video";
import { useVideoJob } from "./use-video-state";
import { VideoPlayer } from "./video-player";

const progressOf = (job: VideoJob, episodeId: string): string => {
  if (job.state !== "making" || job.episodeId !== episodeId) {
    return "Making the video of another episode";
  }
  return job.done < job.total
    ? `Picture ${String(job.done + 1)} of ${String(job.total)}`
    : "Putting it together";
};

interface VideoPanelProps {
  episodeId: string;
  language?: Language;
  onChanged: () => Promise<void>;
  saved: VideoState;
}

export const VideoPanel = ({ episodeId, language, onChanged, saved }: VideoPanelProps) => {
  const job = useVideoJob(episodeId, saved, language);
  const [problem, setProblem] = useState("");
  const { missing, video } = saved;
  const isMaking = job.state === "making";

  const run = async (work: Promise<Problem | { ok: true }>): Promise<void> => {
    setProblem(problemOf(await work));
    await onChanged();
  };

  return (
    <section aria-label="Video" className="space-y-4">
      <p className="text-sm text-pretty text-muted-foreground">
        The app makes the video on this computer, from the approved pictures and recordings. It
        needs ffmpeg.
      </p>
      {isMaking ? (
        <JobRunning
          onStop={() => {
            void window.storypilot.video.stop();
          }}
          text={progressOf(job, episodeId)}
        />
      ) : null}
      <ProblemText problem={problem} />
      {job.state === "failed" && job.episodeId === episodeId ? (
        <ProblemText problem={job.problem} />
      ) : null}
      {missing.length > 0 ? (
        <div className="space-y-1 text-sm">
          <p className="font-medium">Before you make the video:</p>
          <ul className="list-disc ps-5">
            {missing.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {video && !video.isCurrent ? (
        <p className="text-sm font-medium">Something changed since this video was made.</p>
      ) : null}
      {/* A video that was made again has the same key, so the time starts a new player. */}
      {video ? <VideoPlayer episodeId={episodeId} key={video.madeAt} language={language} /> : null}
      <div className="flex flex-wrap gap-3">
        {video ? (
          <Button
            onClick={() => {
              void run(window.storypilot.video.show({ episodeId, language }));
            }}
            variant="outline"
          >
            Show in folder
          </Button>
        ) : null}
        {missing.length === 0 ? (
          <Button
            disabled={isMaking}
            onClick={() => {
              void run(window.storypilot.video.make({ episodeId, language }));
            }}
            variant={video?.isCurrent ? "outline" : "default"}
          >
            {video?.isCurrent ? "Make again" : "Make video"}
          </Button>
        ) : null}
      </div>
    </section>
  );
};
