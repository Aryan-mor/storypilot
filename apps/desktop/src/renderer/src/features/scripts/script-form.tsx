import { useState } from "react";
import { Field } from "@/components/field";
import { OptionField } from "@/components/option-field";
import { ProblemText } from "@/components/problem-text";
import { useSaving } from "@/lib/use-saving";
import { MAX_IDEA_LENGTH } from "@packages/core/scripts/script-limits";
import { LANGUAGES, type Language } from "@packages/db/episodes/languages";
import { EPISODE_ENDINGS, type EpisodeEnding } from "@packages/db/scripts/endings";
import { Button } from "@packages/ui/components/button";
import { Textarea } from "@packages/ui/components/textarea";

const LANGUAGE_TITLES = {
  en: "English",
  fa: "Persian",
} as const satisfies Record<Language, string>;

export const endingTitle = (ending: EpisodeEnding): string => {
  switch (ending) {
    case "end_of_story":
      return "End of story";
    case "question":
      return "Question";
    case "to_be_continued":
      return "To be continued";
  }
};

const endingHint = (ending: EpisodeEnding): string => {
  switch (ending) {
    case "end_of_story":
      return "The situation, what goes wrong, and how the story ends. Only the characters of this episode can appear in it.";
    case "question":
      return "The situation, what goes wrong, and where it should stop for the vote. Only the characters of this episode can appear in it.";
    case "to_be_continued":
      return "The situation, what goes wrong, and where it should stop so the story can go on later. Only the characters of this episode can appear in it.";
  }
};

export interface ScriptWishText {
  ending: EpisodeEnding;
  idea: string;
  language: Language;
}

interface ScriptFormProps {
  firstWish: ScriptWishText;
  isBusy: boolean;
  /** Returns the problem, or an empty text when the script was asked for. */
  onSubmit: (wish: ScriptWishText) => Promise<string>;
}

export const ScriptForm = ({ firstWish, isBusy, onSubmit }: ScriptFormProps) => {
  const [ending, setEnding] = useState(firstWish.ending);
  const [idea, setIdea] = useState(firstWish.idea);
  const [language, setLanguage] = useState(firstWish.language);
  const { isSaving, problem, submit } = useSaving(() => onSubmit({ ending, idea, language }));

  return (
    <form className="space-y-4" onSubmit={submit}>
      <Field hint={endingHint(ending)} label="What happens in this episode?">
        {({ hintId, id }) => (
          <Textarea
            aria-describedby={hintId}
            className="max-h-80 min-h-28"
            dir="auto"
            id={id}
            maxLength={MAX_IDEA_LENGTH}
            onChange={(event) => {
              setIdea(event.target.value);
            }}
            value={idea}
          />
        )}
      </Field>
      <div className="flex flex-wrap gap-4">
        <div className="max-w-48">
          <OptionField
            label="Language"
            onChange={setLanguage}
            options={LANGUAGES}
            titleOf={(option) => LANGUAGE_TITLES[option]}
            value={language}
          />
        </div>
        <div className="max-w-56">
          <OptionField
            label="Ending"
            onChange={setEnding}
            options={EPISODE_ENDINGS}
            titleOf={endingTitle}
            value={ending}
          />
        </div>
      </div>
      <ProblemText problem={problem} />
      <Button disabled={isBusy || isSaving || idea.trim() === ""} type="submit">
        Write the script
      </Button>
    </form>
  );
};
