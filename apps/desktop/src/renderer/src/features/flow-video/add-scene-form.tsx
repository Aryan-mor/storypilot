import { useState } from "react";
import { Field } from "@/components/field";
import { ProblemText } from "@/components/problem-text";
import { useSaving } from "@/lib/use-saving";
import { Button } from "@packages/ui/components/button";
import { Textarea } from "@packages/ui/components/textarea";

export interface ShotName {
  id: string;
  title: string;
}

interface AddSceneFormProps {
  /** Returns the problem, or an empty text when it worked. */
  onAdd: (scene: { prompt: string; shotIds: string[] }) => Promise<string>;
  shots: readonly ShotName[];
}

const SELECT = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";

export const AddSceneForm = ({ onAdd, shots }: AddSceneFormProps) => {
  const [first, setFirst] = useState(0);
  const [last, setLast] = useState(0);
  const [prompt, setPrompt] = useState("");
  const { isSaving, problem, submit } = useSaving(async () => {
    const shotIds = shots.slice(first, Math.max(first, last) + 1).map(({ id }) => id);
    const next = await onAdd({ prompt, shotIds });
    if (!next) {
      setPrompt("");
    }
    return next;
  });
  const options = shots.map(({ id, title }, index) => (
    <option key={id} value={index}>
      {title}
    </option>
  ));

  return (
    <form className="space-y-3 rounded-lg border border-dashed p-4" onSubmit={submit}>
      <h3 className="font-medium">Add a scene</h3>
      <div className="flex flex-wrap gap-3">
        <Field label="First shot">
          {({ id }) => (
            <select
              className={SELECT}
              id={id}
              onChange={({ target }) => {
                setFirst(Number(target.value));
              }}
              value={first}
            >
              {options}
            </select>
          )}
        </Field>
        <Field label="Last shot">
          {({ id }) => (
            <select
              className={SELECT}
              id={id}
              onChange={({ target }) => {
                setLast(Number(target.value));
              }}
              value={Math.max(first, last)}
            >
              {options}
            </select>
          )}
        </Field>
      </div>
      <Field
        hint="In English: what moves, the camera, who says what and the sound. The start frame is the picture of the first shot."
        label="Prompt for Flow"
      >
        {({ hintId, id }) => (
          <Textarea
            aria-describedby={hintId}
            id={id}
            onChange={({ target }) => {
              setPrompt(target.value);
            }}
            required
            value={prompt}
          />
        )}
      </Field>
      <ProblemText problem={problem} />
      <Button disabled={isSaving || !prompt.trim()} size="sm" type="submit" variant="outline">
        Add scene
      </Button>
    </form>
  );
};
