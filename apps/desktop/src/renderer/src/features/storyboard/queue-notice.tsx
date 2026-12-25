import { JobFailed } from "@/components/job-progress";
import { PictureProgress } from "@/features/pictures/picture-progress";
import type { PictureState } from "../../../../shared/pictures";
import type { QueueState } from "../../../../shared/storyboard";

interface QueueNoticeProps {
  /** The episode that the page shows, if any. */
  episodeId: string | undefined;
  picture: PictureState;
  queue: QueueState;
}

/** What is being drawn, or why the drawing paused. A warning from Flow shows in every episode. */
export const QueueNotice = ({ episodeId, picture, queue }: QueueNoticeProps) => {
  switch (queue.state) {
    case "drawing": {
      return queue.episodeId === episodeId ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">{queue.title}</p>
          {picture.state === "working" ? <PictureProgress state={picture} /> : null}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Pictures of another episode are being drawn.
        </p>
      );
    }
    case "idle": {
      return null;
    }
    case "paused": {
      return queue.isWarning || queue.episodeId === episodeId ? (
        <JobFailed
          isWarning={queue.isWarning}
          onContinue={() => {
            void window.storypilot.storyboard.clear();
          }}
          problem={queue.problem}
          site="Flow"
        />
      ) : null;
    }
  }
};
