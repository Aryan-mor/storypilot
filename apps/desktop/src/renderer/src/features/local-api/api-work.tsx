import { JobRunning } from "@/components/job-progress";
import { CHAT_STEP_TEXT } from "@/features/chat/chat-progress";
import { PICTURE_STEP_TEXT } from "@/features/pictures/picture-progress";
import type { ApiActivity } from "../../../../shared/local-api";

const runningText = (running: NonNullable<ApiActivity["running"]>): string => {
  if (running.kind === "picture") {
    return PICTURE_STEP_TEXT[running.step];
  }
  return running.step === "answering"
    ? "Gemini is writing the answer."
    : CHAT_STEP_TEXT[running.step];
};

const waitingText = ({ running, waiting }: ApiActivity): string => {
  if (waiting === 0) {
    return running ? "" : "No request is running.";
  }
  const requests = waiting === 1 ? "1 request waits" : `${waiting} requests wait`;
  if (!running) {
    return `${requests} for StoryPilot's own work in Chrome to finish.`;
  }
  return `${requests} for ${waiting === 1 ? "its" : "their"} turn.`;
};

/** What the requests of programs are doing now. */
export const ApiWork = ({ activity }: { activity: ApiActivity }) => (
  <>
    {activity.running ? (
      <JobRunning
        onStop={() => {
          void window.storypilot.localApi.stop();
        }}
        text={runningText(activity.running)}
      />
    ) : null}
    <p className="text-sm text-muted-foreground empty:hidden">{waitingText(activity)}</p>
  </>
);
