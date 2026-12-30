import { useState } from "react";
import { Field } from "@/components/field";
import { ProblemText } from "@/components/problem-text";
import { problemOf } from "@/lib/command-result";
import { useSaving } from "@/lib/use-saving";
import type { CommandOutput } from "@packages/core/commands";
import { lengthProblem } from "@packages/core/stories/episode-length";
import { DEFAULT_MAX_SECONDS, DEFAULT_MIN_SECONDS } from "@packages/core/stories/story-limits";
import { Button } from "@packages/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@packages/ui/components/card";
import { Input } from "@packages/ui/components/input";

interface StoryLengthFormProps {
  onChanged: () => Promise<void>;
  story: CommandOutput<"stories.rename">;
}

const parseSeconds = (text: string): number => Number(text);

export const StoryLengthForm = ({ onChanged, story }: StoryLengthFormProps) => {
  const [minText, setMinText] = useState(String(story.minSeconds));
  const [maxText, setMaxText] = useState(String(story.maxSeconds));
  const { isSaving, problem, submit } = useSaving(async () => {
    const minSeconds = parseSeconds(minText);
    const maxSeconds = parseSeconds(maxText);
    const invalid = lengthProblem(minSeconds, maxSeconds);
    if (invalid) {
      return invalid;
    }
    const result = await window.storypilot.run("stories.setLength", {
      id: story.id,
      maxSeconds,
      minSeconds,
    });
    const nextProblem = problemOf(result);
    if (!nextProblem) {
      await onChanged();
    }
    return nextProblem;
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Episode length</CardTitle>
        <CardDescription>
          The minimum is how long the spoken lines should last. The maximum is the whole finished
          video, including the end card. A new story starts at {DEFAULT_MIN_SECONDS} and{" "}
          {DEFAULT_MAX_SECONDS} seconds, so the video stays within 3 minutes.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={submit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field hint="Spoken lines, in seconds." label="Minimum">
              {({ hintId, id }) => (
                <Input
                  aria-describedby={hintId}
                  id={id}
                  inputMode="numeric"
                  min={1}
                  onChange={({ target }) => {
                    setMinText(target.value);
                  }}
                  step={1}
                  type="number"
                  value={minText}
                />
              )}
            </Field>
            <Field hint="Whole video, including the end card, in seconds." label="Maximum">
              {({ hintId, id }) => (
                <Input
                  aria-describedby={hintId}
                  id={id}
                  inputMode="numeric"
                  min={1}
                  onChange={({ target }) => {
                    setMaxText(target.value);
                  }}
                  step={1}
                  type="number"
                  value={maxText}
                />
              )}
            </Field>
          </div>
          <ProblemText problem={problem} />
          <Button disabled={isSaving} type="submit">
            Save length
          </Button>
        </form>
      </CardContent>
    </Card>
  );
};
