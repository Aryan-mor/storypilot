import type { PictureStep } from "@packages/protocol/picture-options";
import { Button } from "@packages/ui/components/button";
import type { PictureState } from "../../../../shared/pictures";
import { PictureResult } from "./picture-result";

const STEP_TEXT = {
  making: "Flow is making the picture.",
  opening: "Opening Flow in Chrome.",
  preparing: "Filling in the prompt, the pictures and the settings.",
  saving: "Saving the picture.",
  waitingForPress: "Ready. Press the arrow button in Flow to make the picture.",
  waitingForRetry: "No picture came. Press Retry on it in Flow, or stop here.",
} as const satisfies Record<PictureStep, string>;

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
        <div className="space-y-4 border-t pt-5">
          <p className="text-sm break-words text-destructive" role="alert">
            {state.problem}
          </p>
          {state.isWarning ? (
            <Button
              onClick={() => {
                void window.storypilot.pictures.clear();
              }}
              variant="outline"
            >
              I looked at Flow, continue
            </Button>
          ) : null}
        </div>
      );
    }
    case "idle": {
      return null;
    }
    case "working": {
      return (
        <div className="flex items-center justify-between gap-4 border-t pt-5">
          <p className="text-sm text-pretty" role="status">
            {STEP_TEXT[state.step]}
          </p>
          <Button
            onClick={() => {
              void window.storypilot.pictures.stop();
            }}
            variant="outline"
          >
            Stop
          </Button>
        </div>
      );
    }
  }
};
