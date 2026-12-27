import { useState } from "react";
import { ProblemText } from "@/components/problem-text";
import { useSaving } from "@/lib/use-saving";
import { Button } from "@packages/ui/components/button";

interface DisconnectFormProps {
  /** Closes the dialog when the problem is empty. */
  finish: (problem: string) => string;
  onChanged: () => Promise<void>;
}

/** Warns when posts still wait, because those may go out all the same. */
export const DisconnectForm = ({ finish, onChanged }: DisconnectFormProps) => {
  const [canForce, setCanForce] = useState(false);
  const { isSaving, problem, submit } = useSaving(async () => {
    const result = await window.storypilot.publish.disconnect(canForce);
    setCanForce(!result.ok && (result.canForce ?? false));
    await onChanged();
    return result.ok ? finish("") : result.problem;
  });

  return (
    <form className="space-y-4" onSubmit={submit}>
      <ProblemText problem={problem} />
      {canForce ? (
        <p className="text-sm text-pretty">
          Is Postiz gone for good? Then you can disconnect anyway. Waiting posts may still go out.
        </p>
      ) : null}
      <Button disabled={isSaving} type="submit" variant={canForce ? "destructive" : "default"}>
        {canForce ? "Disconnect anyway" : "Disconnect"}
      </Button>
    </form>
  );
};
