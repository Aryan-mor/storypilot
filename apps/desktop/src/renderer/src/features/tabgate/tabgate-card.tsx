import { useState } from "react";
import { ProblemText } from "@/components/problem-text";
import { problemOf } from "@/lib/command-result";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@packages/ui/components/card";
import type { TabgateResult, TabgateState } from "../../../../shared/tabgate";
import { ConnectDialog } from "./connect-dialog";
import { TabgateMenu } from "./tabgate-menu";
import { TabgateStateView } from "./tabgate-state-view";
import { viewOfTabgate, type TabgateButton } from "./tabgate-view";
import { useTabgate } from "./use-tabgate";

export const TabgateCard = ({ savedState }: { savedState: TabgateState }) => {
  const state = useTabgate(savedState);
  const [problem, setProblem] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [isDialogHidden, setIsDialogHidden] = useState(false);
  const { tabgate } = window.storypilot;

  const run = async (work: () => Promise<TabgateResult>): Promise<void> => {
    setIsBusy(true);
    setProblem(problemOf(await work()));
    setIsBusy(false);
  };

  const connect = (): void => {
    setIsDialogHidden(false);
    void run(tabgate.connect);
  };

  const cancel = (): void => {
    void tabgate.cancelConnect();
  };

  const openTabgate = (): void => {
    void run(() => tabgate.open("open"));
  };

  const download = (): void => {
    void run(() => tabgate.open("download"));
  };

  const actions: Record<TabgateButton, () => void> = {
    cancel,
    connect,
    connectAgain: connect,
    getTabgate: download,
    getUpdate: download,
    lookAgain: () => void tabgate.read(),
    open: openTabgate,
    start: () => void run(() => tabgate.open("start")),
  };

  // Why connecting failed comes with the state, and outlasts the click.
  const failure = state.state === "notConnected" && state.problem ? state.problem : problem;

  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>tabgate</CardTitle>
        <CardDescription>A separate program for Gemini and Google Flow.</CardDescription>
        {state.hasConnection ? (
          <CardAction>
            <TabgateMenu onOpenTabgate={openTabgate} />
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4">
        <TabgateStateView
          isBusy={isBusy}
          onAction={(action) => {
            actions[action]();
          }}
          view={viewOfTabgate(state)}
        />
        <ProblemText problem={failure} />
      </CardContent>
      <ConnectDialog
        code={state.state === "waiting" && !isDialogHidden ? state.code : undefined}
        onCancel={cancel}
        onClose={() => {
          setIsDialogHidden(true);
        }}
        onOpenTabgate={openTabgate}
      />
    </Card>
  );
};
