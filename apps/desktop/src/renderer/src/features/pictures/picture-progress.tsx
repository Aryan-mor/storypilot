import { JobFailed, JobRunning } from "@/components/job-progress";
import type { PictureStep } from "@packages/protocol/picture-options";
import type { PictureState } from "../../../../shared/pictures";
import { PictureResult } from "./picture-result";

export const PICTURE_STEP_TEXT = {
  inLine: "Waiting for another request in Chrome to finish.",
  making: "Making the picture.",
  opening: "Opening Flow in Chrome.",
  preparing: "Filling in the prompt, the pictures and the settings.",
  saving: "Saving the picture.",
  waitingForPress: "Ready. Press the arrow button in Flow to make the picture.",
  waitingForRetry: "No picture came. Press Retry on it in Flow, or stop here.",
} as const satisfies Record<PictureStep | "inLine", string>;

interface PictureProgressProps {
  state: PictureState;
}

export const PictureProgress = ({ state }: PictureProgressProps) => {
  switch (state.state) {
    case "done": {
      return <PictureResult file={state.file} path={state.path} />;
    }
    case "failed": {
      return (
        <JobFailed
          isWarning={state.isWarning}
          onContinue={() => {
            void window.storypilot.pictures.clear();
          }}
          problem={state.problem}
          site="Flow"
        />
      );
    }
    case "idle": {
      return null;
    }
    case "working": {
      return (
        <JobRunning
          onStop={() => {
            void window.storypilot.pictures.stop();
          }}
          text={PICTURE_STEP_TEXT[state.step]}
        />
      );
    }
  }
};
