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
  <div className="space-y-4 border-t pt-5">
    <ProblemText problem={problem} />
    {isWarning ? (
      <Button onClick={onContinue} variant="outline">
        I looked at {site}, continue
      </Button>
    ) : null}
  </div>
);

interface JobRunningProps {
  onStop: () => void;
  text: string;
}

export const JobRunning = ({ onStop, text }: JobRunningProps) => (
  <div className="flex items-center justify-between gap-4 border-t pt-5">
    <p className="text-sm text-pretty" role="status">
      {text}
    </p>
    <Button onClick={onStop} variant="outline">
      Stop
    </Button>
  </div>
);
