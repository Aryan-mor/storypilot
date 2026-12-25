import { useSaving } from "@/lib/use-saving";
import { Button } from "@packages/ui/components/button";
import { ProblemText } from "./problem-text";

interface ConfirmFormProps {
  buttonText: string;
  /** Returns the problem, or an empty text when it worked. */
  onSubmit: () => Promise<string>;
}

/** The button of a dialog that only asks for a yes. */
export const ConfirmForm = ({ buttonText, onSubmit }: ConfirmFormProps) => {
  const { isSaving, problem, submit } = useSaving(onSubmit);
  return (
    <form className="space-y-4" onSubmit={submit}>
      <ProblemText problem={problem} />
      <Button disabled={isSaving} type="submit">
        {buttonText}
      </Button>
    </form>
  );
};
