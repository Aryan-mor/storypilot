import { useState, type SyntheticEvent } from "react";

/** For a form that saves something. `save` returns the problem, or an empty text when it worked. */
export const useSaving = (save: () => Promise<string>) => {
  const [problem, setProblem] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const run = async (): Promise<void> => {
    setIsSaving(true);
    const nextProblem = await save();
    setIsSaving(false);
    setProblem(nextProblem);
  };

  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    void run();
  };

  return { isSaving, problem, submit };
};
