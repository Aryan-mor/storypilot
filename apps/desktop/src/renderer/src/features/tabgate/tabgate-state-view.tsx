import { FormDialogButton } from "@/components/form-dialog-button";
import { problemOf } from "@/lib/command-result";
import { Button } from "@packages/ui/components/button";
import type { TabgateInput } from "../../../../shared/tabgate";
import { ManualForm } from "./manual-form";
import type { TabgateButton, TabgateView } from "./tabgate-view";

const BUTTON_TEXTS: Record<TabgateButton, string> = {
  cancel: "Cancel",
  connect: "Connect",
  connectAgain: "Connect again",
  getTabgate: "Get tabgate",
  getUpdate: "Get the update",
  lookAgain: "Look again",
  open: "Open tabgate",
  start: "Start tabgate",
};

const saveByHand = async (input: TabgateInput): Promise<string> =>
  problemOf(await window.storypilot.tabgate.save(input));

interface TabgateStateViewProps {
  isBusy: boolean;
  onAction: (action: TabgateButton) => void;
  view: TabgateView;
}

export const TabgateStateView = ({ isBusy, onAction, view }: TabgateStateViewProps) => (
  <>
    <div className="space-y-2 text-sm text-pretty break-words" role="status">
      {view.lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
    <div className="flex flex-wrap gap-2">
      {view.actions.map((action, index) =>
        action === "enterManually" ? (
          <FormDialogButton
            buttonText="Enter address and key"
            description="For a tabgate that StoryPilot does not find by itself."
            key={action}
            title="Enter address and key"
            variant="ghost"
          >
            {(finish) => <ManualForm onSubmit={async (input) => finish(await saveByHand(input))} />}
          </FormDialogButton>
        ) : (
          <Button
            disabled={isBusy}
            key={action}
            onClick={() => {
              onAction(action);
            }}
            size="sm"
            variant={index === 0 ? "default" : "outline"}
          >
            {BUTTON_TEXTS[action]}
          </Button>
        ),
      )}
    </div>
  </>
);
