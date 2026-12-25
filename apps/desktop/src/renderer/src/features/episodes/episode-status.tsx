import { ChatProgress } from "@/features/chat/chat-progress";
import { PictureProgress } from "@/features/pictures/picture-progress";
import { QueueNotice } from "@/features/storyboard/queue-notice";
import { Card, CardContent, CardHeader, CardTitle } from "@packages/ui/components/card";
import type { ChatState } from "../../../../shared/chat";
import type { PictureState } from "../../../../shared/pictures";
import type { QueueState } from "../../../../shared/storyboard";

interface EpisodeStatusProps {
  chat: ChatState;
  episodeId: string;
  picture: PictureState;
  queue: QueueState;
}

/** What Chrome does now, or why it stopped. Shown above the tabs, because it blocks all of them. */
export const EpisodeStatus = ({ chat, episodeId, picture, queue }: EpisodeStatusProps) => {
  // The queue notice shows what its own queue does, so the Flow card shows everything else.
  const isQueueProblem =
    queue.state === "paused" && picture.state === "failed" && queue.problem === picture.problem;
  const isFlowShown =
    queue.state !== "drawing" &&
    !isQueueProblem &&
    (picture.state === "working" || picture.state === "failed");

  return (
    <>
      {/* Stays in view, because Gemini takes minutes and the buttons are off meanwhile. */}
      <div className="sticky top-3 z-10 rounded-lg bg-background empty:hidden">
        <ChatProgress episodeId={episodeId} state={chat} />
      </div>
      <QueueNotice episodeId={episodeId} picture={picture} queue={queue} />
      {isFlowShown ? (
        <Card>
          <CardHeader>
            <CardTitle>Google Flow</CardTitle>
          </CardHeader>
          <CardContent>
            <PictureProgress state={picture} />
          </CardContent>
        </Card>
      ) : null}
    </>
  );
};
