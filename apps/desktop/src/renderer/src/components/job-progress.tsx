import { LoaderCircle } from "lucide-react";
import { ProblemText } from "@/components/problem-text";
import { Button } from "@packages/ui/components/button";

interface JobFailedProps {
  /** Nothing starts again until the user looked and lifted it on tabgate's own page. */
  isWarning: boolean;
  problem: string;
}

const openTabgate = (): void => {
  void window.storypilot.tabgate.open("open");
};

export const JobFailed = ({ isWarning, problem }: JobFailedProps) => (
  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted p-4">
    <div className="space-y-1">
      <ProblemText problem={problem} />
      {isWarning ? (
        <p className="text-sm text-muted-foreground">
          Look at it in Chrome, then lift the warning in tabgate.
        </p>
      ) : null}
    </div>
    {isWarning ? (
      <Button onClick={openTabgate} variant="outline">
        Open tabgate
      </Button>
    ) : null}
  </div>
);

interface JobRunningProps {
  /** Without it, the job can no longer be stopped. */
  onStop?: () => void;
  text: string;
}

export const JobRunning = ({ onStop, text }: JobRunningProps) => (
  <div className="flex items-center gap-3 rounded-lg border bg-muted p-4">
    <LoaderCircle aria-hidden className="size-5 shrink-0 animate-spin" />
    <p className="mr-auto text-sm font-medium text-pretty" role="status">
      {text}
    </p>
    {onStop ? (
      <Button onClick={onStop} variant="outline">
        Stop
      </Button>
    ) : null}
  </div>
);
