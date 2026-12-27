import { LoaderCircle } from "lucide-react";
import { ProblemText } from "@/components/problem-text";
import { Button } from "@packages/ui/components/button";

interface JobFailedProps {
  /** The user must look at this site before anything can start again. */
  isWarning: boolean;
  onContinue: () => void;
  problem: string;
  site: string;
}

export const JobFailed = ({ isWarning, onContinue, problem, site }: JobFailedProps) => (
  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted p-4">
    <ProblemText problem={problem} />
    {isWarning ? (
      <Button onClick={onContinue} variant="outline">
        I looked at {site}, continue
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
