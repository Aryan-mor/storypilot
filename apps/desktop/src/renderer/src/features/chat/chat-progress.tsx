import { JobFailed, JobRunning } from "@/components/job-progress";
import type { ChatStep } from "@packages/protocol/chat-steps";
import type { ChatState } from "../../../../shared/chat";

const STEP_TEXT = {
  answering: "The script is being written. This can take a few minutes.",
  opening: "Opening Gemini in Chrome.",
  preparing: "Sending the message.",
} as const satisfies Record<ChatStep, string>;

const CHECKING_TEXT =
  "The script is being checked as writer, director and camera operator. It may still change.";

const workingText = ({ isChecking, step }: Extract<ChatState, { state: "working" }>): string =>
  isChecking ? CHECKING_TEXT : STEP_TEXT[step];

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
