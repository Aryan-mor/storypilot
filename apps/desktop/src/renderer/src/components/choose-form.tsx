import { Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { ProblemText } from "@/components/problem-text";
import { useSaving } from "@/lib/use-saving";
import type { ACCOUNTS, CHARACTERS, PLACES, PROJECTS } from "@/sections";
import { Button } from "@packages/ui/components/button";
import { Checkbox } from "@packages/ui/components/checkbox";
import { Label } from "@packages/ui/components/label";

interface ChooseFormProps {
  items: readonly { id: string; name: string }[];
  chosenIds: readonly string[];
  /** What to do when there is nothing to choose from. */
  emptyText: string;
  /** Returns the problem, or an empty text when it worked. */
  onSubmit: (ids: string[]) => Promise<string>;
  /** The page where the user gets more to choose from. */
  source: typeof ACCOUNTS | typeof CHARACTERS | typeof PLACES | typeof PROJECTS;
}

/** Chooses any number of characters, places or channels. */
export const ChooseForm = ({ items, chosenIds, emptyText, onSubmit, source }: ChooseFormProps) => {
  const formId = useId();
  const [chosen, setChosen] = useState<readonly string[]>(chosenIds);
  const { isSaving, problem, submit } = useSaving(() => onSubmit([...chosen]));

  if (items.length === 0) {
    return (
      <EmptyState
        action={
          <Button asChild size="sm" variant="outline">
            <Link to={`/${source.slug}`}>Go to {source.title}</Link>
          </Button>
        }
      >
        {emptyText}
      </EmptyState>
    );
  }
  return (
    <form className="space-y-4" onSubmit={submit}>
      <ul className="max-h-80 space-y-3 overflow-y-auto p-1">
        {items.map(({ id, name }) => (
          <li className="flex items-center gap-2" key={id}>
            <Checkbox
              checked={chosen.includes(id)}
              id={`${formId}-${id}`}
              onCheckedChange={(isChosen) => {
                setChosen((old) =>
                  isChosen === true ? [...old, id] : old.filter((other) => other !== id),
                );
              }}
            />
            <Label htmlFor={`${formId}-${id}`}>
              <bdi>{name}</bdi>
            </Label>
          </li>
        ))}
      </ul>
      <ProblemText problem={problem} />
      <Button disabled={isSaving} type="submit">
        Save
      </Button>
    </form>
  );
};
