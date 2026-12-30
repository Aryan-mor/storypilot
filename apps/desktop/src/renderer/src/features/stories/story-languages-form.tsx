import { useState } from "react";
import { ProblemText } from "@/components/problem-text";
import { problemOf } from "@/lib/command-result";
import { useSaving } from "@/lib/use-saving";
import type { CommandOutput } from "@packages/core/commands";
import { languageName } from "@packages/db/episodes/languages";
import { Button } from "@packages/ui/components/button";
import { LanguageFields, type LanguageChoice } from "./language-fields";

interface StoryLanguagesFormProps {
  finish: (problem: string) => string;
  hasScript: boolean;
  onChanged: () => Promise<void>;
  story: CommandOutput<"stories.rename">;
}

export const StoryLanguagesForm = ({
  finish,
  hasScript,
  onChanged,
  story,
}: StoryLanguagesFormProps) => {
  const [choice, setChoice] = useState<LanguageChoice>({
    languages: [...story.languages],
    originalLanguage: story.originalLanguage ?? "",
  });
  const { isSaving, problem, submit } = useSaving(async () => {
    if (choice.originalLanguage === "") {
      return finish("Choose the original language");
    }
    const result = await window.storypilot.run("stories.setLanguages", {
      id: story.id,
      languages: choice.languages,
      originalLanguage: choice.originalLanguage,
    });
    await onChanged();
    return finish(problemOf(result));
  });

  return (
    <form className="space-y-4" onSubmit={submit}>
      <p className="text-sm text-muted-foreground">
        This story uses {story.languages.map((language) => languageName(language)).join(", ")}. A
        language can be removed only when nothing has been made in it.
      </p>
      {story.originalLanguage === null ? (
        <p className="text-sm text-muted-foreground">
          The episodes of this story do not agree on one original language. Choose it here.
        </p>
      ) : null}
      <LanguageFields
        lockedOriginal={hasScript && story.originalLanguage !== null}
        onChange={setChoice}
        value={choice}
      />
      <ProblemText problem={problem} />
      <Button disabled={isSaving || choice.originalLanguage === ""} type="submit">
        Save languages
      </Button>
    </form>
  );
};
