import { JobFailed, JobRunning } from "@/components/job-progress";
import { PICTURE_STEP_TEXT } from "@packages/bridge/step-texts";
import type { PictureState } from "../../../../shared/pictures";
import { PictureResult } from "./picture-result";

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
