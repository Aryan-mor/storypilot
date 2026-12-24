import { JobFailed, JobRunning } from "@/components/job-progress";
import type { ChatStep } from "@packages/protocol/chat-steps";
import type { ChatState } from "../../../../shared/chat";

const STEP_TEXT = {
  answering: "Gemini is writing. This can take a few minutes.",
  opening: "Opening Gemini in Chrome.",
  preparing: "Sending the message.",
} as const satisfies Record<ChatStep, string>;

interface ChatProgressProps {
  state: ChatState;
  storyId: string;
}

/** Shows what happened to the message of one story. */
export const ChatProgress = ({ state, storyId }: ChatProgressProps) => {
  switch (state.state) {
    case "done":
    case "idle": {
      return null;
    }
    case "failed": {
      // A warning stops the messages of every story.
      return state.storyId === storyId || state.isWarning ? (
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
            state.storyId === storyId ? STEP_TEXT[state.step] : "Gemini works on another story."
          }
        />
      );
    }
  }
};
