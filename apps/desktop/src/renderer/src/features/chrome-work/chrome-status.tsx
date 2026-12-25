import { ChatProgress } from "@/features/chat/chat-progress";
import { PictureProgress } from "@/features/pictures/picture-progress";
import { QueueNotice } from "@/features/storyboard/queue-notice";
import { Card, CardContent, CardHeader, CardTitle } from "@packages/ui/components/card";
import type { ChromeWork } from "./use-chrome-work";

interface ChromeStatusProps {
  /** The episode that the page shows, if any. */
  episodeId?: string;
  work: ChromeWork;
}

/** What Chrome does now, or why it stopped. Shown above everything that it blocks. */
export const ChromeStatus = ({ episodeId, work: { chat, picture, queue } }: ChromeStatusProps) => {
  // The queue notice shows what its own queue does, so the picture card shows everything else.
  const isQueueProblem =
    queue.state === "paused" && picture.state === "failed" && queue.problem === picture.problem;
  const isPictureShown =
    queue.state !== "drawing" &&
    !isQueueProblem &&
    (picture.state === "working" || picture.state === "failed");

  return (
    <>
      {/* Stays in view, because a script takes minutes and the buttons are off meanwhile. */}
      <div className="sticky top-3 z-10 rounded-lg bg-background empty:hidden">
        <ChatProgress episodeId={episodeId} state={chat} />
      </div>
      <QueueNotice episodeId={episodeId} picture={picture} queue={queue} />
      {isPictureShown ? (
        <Card>
          <CardHeader>
            <CardTitle>Pictures</CardTitle>
          </CardHeader>
          <CardContent>
            <PictureProgress state={picture} />
          </CardContent>
        </Card>
      ) : null}
    </>
  );
};
