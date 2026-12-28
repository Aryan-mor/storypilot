import { JobFailed, JobRunning } from "@/components/job-progress";
import type { ChatStep } from "@packages/protocol/chat-steps";
import type { ChatState } from "../../../../shared/chat";

const ANSWERING_TEXT = {
  script: "The script is being written. This can take a few minutes.",
  text: "The text of the post is being written.",
} as const;

export const CHAT_STEP_TEXT = {
  inLine: "Waiting for another request in Chrome to finish.",
  opening: "Opening Gemini in Chrome.",
  preparing: "Sending the message.",
} as const satisfies Record<Exclude<ChatStep, "answering"> | "inLine", string>;

const CHECKING_TEXT =
  "The script is being checked as writer, director and camera operator. It may still change.";

const workingText = ({
  isChecking,
  step,
  subject,
}: Extract<ChatState, { state: "working" }>): string => {
  if (isChecking) {
    return CHECKING_TEXT;
  }
  return step === "answering" ? ANSWERING_TEXT[subject] : CHAT_STEP_TEXT[step];
};

interface ChatProgressProps {
  /** The episode that the page shows, if any. */
  episodeId: string | undefined;
  state: ChatState;
}

/** Shows what happened to the message of one episode. */
export const ChatProgress = ({ episodeId, state }: ChatProgressProps) => {
  switch (state.state) {
    case "done":
    case "idle": {
      return null;
    }
    case "failed": {
      // A warning stops the messages of every episode.
      return state.episodeId === episodeId || state.isWarning ? (
        <JobFailed
          isWarning={state.isWarning}
          onContinue={() => {
            void window.storypilot.chat.clear();
          }}
          problem={state.problem}
          site="Gemini"
        />
      ) : null;
    }
    case "working": {
      return (
        <JobRunning
          onStop={() => {
            void window.storypilot.chat.stop();
          }}
          text={
            state.episodeId === episodeId ? workingText(state) : "Another episode is being written."
          }
        />
      );
    }
  }
};
