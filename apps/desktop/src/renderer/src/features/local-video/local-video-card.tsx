import { useState } from "react";
import { toast } from "sonner";
import { ActionMenu } from "@/components/action-menu";
import { ProblemText } from "@/components/problem-text";
import { problemOf } from "@/lib/command-result";
import { Button } from "@packages/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@packages/ui/components/card";
import type { LocalVideoResult, LocalVideoState } from "../../../../shared/local-video";

const linesOf = (state: LocalVideoState): readonly string[] => {
  switch (state.state) {
    case "notConnected": {
      return [
        "WanGP is a free program that you install yourself. It needs an NVIDIA graphics card with 8 GB of memory.",
      ];
    }
    case "ready": {
      return [`Ready. Videos are made on ${state.card}.`, ...state.warnings];
    }
    case "broken": {
      return [];
    }
  }
};

const copyLog = async (): Promise<void> => {
  if (await window.storypilot.localVideo.copyLog()) {
    toast.success("Log copied");
  } else {
    toast.info("No video was made yet");
  }
};

export const LocalVideoCard = ({ savedState }: { savedState: LocalVideoState }) => {
  const [state, setState] = useState(savedState);
  const [problem, setProblem] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const { localVideo } = window.storypilot;

  const run = async (work: () => Promise<LocalVideoResult>): Promise<void> => {
    setIsBusy(true);
    const result = await work();
    if (result.ok) {
      setState(result.state);
    }
    setProblem(problemOf(result));
    setIsBusy(false);
  };

  const choose = (): void => {
    void run(localVideo.chooseFolder);
  };
  const lookAgain = (): void => {
    void run(async () => ({ ok: true, state: await localVideo.read() }));
  };

  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>Local video</CardTitle>
        <CardDescription>Turns pictures into short videos on this computer.</CardDescription>
        {state.state === "notConnected" ? null : (
          <CardAction>
            <ActionMenu
              actions={[
                { isDisabled: isBusy, label: "Choose another folder", run: choose },
                { label: "Copy log", run: () => void copyLog() },
                {
                  isDisabled: isBusy,
                  label: "Disconnect",
                  run: () => void run(localVideo.forgetFolder),
                },
              ]}
              name="Local video"
            />
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2 text-sm text-pretty break-words" role="status">
          {linesOf(state).map((line) => (
            <p key={line}>{line}</p>
          ))}
          {state.state === "notConnected" ? null : (
            <p className="text-muted-foreground">{state.folder}</p>
          )}
        </div>
        <ProblemText problem={problem || (state.state === "broken" ? state.problem : "")} />
        {state.state === "notConnected" ? (
          <Button disabled={isBusy} onClick={choose} size="sm">
            Use an existing WanGP folder
          </Button>
        ) : null}
        {state.state === "broken" ? (
          <Button disabled={isBusy} onClick={lookAgain} size="sm" variant="outline">
            Look again
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
};
