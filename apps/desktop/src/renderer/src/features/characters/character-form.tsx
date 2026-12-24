import { useState } from "react";
import { Field } from "@/components/field";
import { ProblemText } from "@/components/problem-text";
import { useSaving } from "@/lib/use-saving";
import {
  MAX_CHARACTER_NAME_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  MAX_OUTFIT_LENGTH,
} from "@packages/core/characters/character-limits";
import { Button } from "@packages/ui/components/button";
import { Input } from "@packages/ui/components/input";
import { Textarea } from "@packages/ui/components/textarea";

export interface CharacterText {
  description: string;
  name: string;
  outfit: string;
}

const EMPTY: CharacterText = { description: "", name: "", outfit: "" };

interface CharacterFormProps {
  firstText?: CharacterText;
  /** Returns the problem, or an empty text when it worked. */
  onSubmit: (text: CharacterText) => Promise<string>;
  submitText: string;
}

/** The same form adds a character and changes one. */
export const CharacterForm = ({ firstText = EMPTY, onSubmit, submitText }: CharacterFormProps) => {
  const [text, setText] = useState(firstText);

  const change = (part: Partial<CharacterText>): void => {
    setText((old) => ({ ...old, ...part }));
  };

  const { isSaving, problem, submit } = useSaving(async () => {
    const nextProblem = await onSubmit(text);
    if (!nextProblem) {
      setText(firstText);
    }
    return nextProblem;
  });

  return (
    <form className="space-y-4" onSubmit={submit}>
      <Field label="Name">
        {({ id }) => (
          <Input
            dir="auto"
            id={id}
            maxLength={MAX_CHARACTER_NAME_LENGTH}
            onChange={(event) => {
              change({ name: event.target.value });
            }}
            value={text.name}
          />
        )}
      </Field>
      <Field
        hint="Age, build, skin, hair, eyes, face and marks, without clothes. Adults only."
        label="Looks"
      >
        {({ hintId, id }) => (
          <Textarea
            aria-describedby={hintId}
            className="max-h-60"
            dir="auto"
            id={id}
            maxLength={MAX_DESCRIPTION_LENGTH}
            onChange={(event) => {
              change({ description: event.target.value });
            }}
            value={text.description}
          />
        )}
      </Field>
      <Field hint="Clothes, shoes and accessories." label="Outfit">
        {({ hintId, id }) => (
          <Textarea
            aria-describedby={hintId}
            className="max-h-40"
            dir="auto"
            id={id}
            maxLength={MAX_OUTFIT_LENGTH}
            onChange={(event) => {
              change({ outfit: event.target.value });
            }}
            value={text.outfit}
          />
        )}
      </Field>
      <ProblemText problem={problem} />
      <Button
        disabled={isSaving || Object.values(text).some((part: string) => part.trim() === "")}
        type="submit"
      >
        {submitText}
      </Button>
    </form>
  );
};
