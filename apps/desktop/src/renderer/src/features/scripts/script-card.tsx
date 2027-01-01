import { useState } from "react";
import { ApprovalBadge } from "@/components/approval-badge";
import { FormDialogButton } from "@/components/form-dialog-button";
import { OptionField } from "@/components/option-field";
import { ProblemText } from "@/components/problem-text";
import { StickyActions } from "@/components/sticky-actions";
import { problemOf } from "@/lib/command-result";
import type { CommandOutput } from "@packages/core/commands";
import { OPTION_COUNT, TEXT_LENGTHS } from "@packages/core/scripts/script-limits";
import { EPISODE_ENDINGS, type EpisodeEnding } from "@packages/db/scripts/endings";
import { Button } from "@packages/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@packages/ui/components/card";
import { Input } from "@packages/ui/components/input";
import { ChangeForm } from "./change-form";
import { endingTitle, ScriptForm, type ScriptWishText } from "./script-form";
import { ScriptView } from "./script-view";

const NARRATOR_NAME = "Narrator";

type Script = NonNullable<CommandOutput<"scripts.get">["script"]>;

interface ScriptCardProps {
  characters: readonly { id: string; name: string }[];
  episodeId: string;
  isBusy: boolean;
  onChanged: () => Promise<void>;
  savedScript: CommandOutput<"scripts.get">;
}

const ClosingForm = ({
  episodeId,
  isBusy,
  onChanged,
  onProblem,
  script,
}: {
  episodeId: string;
  isBusy: boolean;
  onChanged: () => Promise<void>;
  onProblem: (problem: string) => void;
  script: Script;
}) => {
  const [teaser, setTeaser] = useState(script.teaser);

  const save = async (): Promise<void> => {
    onProblem(
      problemOf(
        await window.storypilot.run("scripts.setClosing", {
          episodeId,
          teaser: teaser.trim(),
        }),
      ),
    );
    await onChanged();
  };

  return (
    <section className="space-y-2">
      <h3 className="text-sm font-medium">Closing teaser</h3>
      <p className="text-sm text-muted-foreground">
        A short question about this episode&apos;s cliffhanger. The follow invite is added after it.
      </p>
      {script.teaser.trim() === "" ? (
        <p className="text-sm font-medium">The closing teaser is missing.</p>
      ) : null}
      <Input
        dir="auto"
        maxLength={TEXT_LENGTHS.teaser}
        onChange={(event) => {
          setTeaser(event.target.value);
        }}
        placeholder="What happens next?"
        value={teaser}
      />
      <Button
        disabled={isBusy || teaser.trim() === ""}
        onClick={() => {
          void save();
        }}
        type="button"
      >
        Save teaser
      </Button>
    </section>
  );
};

const VoteForm = ({
  episodeId,
  isBusy,
  onChanged,
  onProblem,
  script,
}: {
  episodeId: string;
  isBusy: boolean;
  onChanged: () => Promise<void>;
  onProblem: (problem: string) => void;
  script: Script;
}) => {
  const [question, setQuestion] = useState(script.question);
  const [options, setOptions] = useState(
    script.options.length >= OPTION_COUNT.min ? [...script.options] : ["", ""],
  );

  const save = async (): Promise<void> => {
    const filled = options.map((option) => option.trim()).filter((option) => option !== "");
    onProblem(
      problemOf(
        await window.storypilot.run("scripts.setVote", {
          episodeId,
          options: filled,
          question: question.trim(),
        }),
      ),
    );
    await onChanged();
  };

  return (
    <section className="space-y-2">
      <h3 className="text-sm font-medium">Vote</h3>
      <Input
        dir="auto"
        maxLength={TEXT_LENGTHS.question}
        onChange={(event) => {
          setQuestion(event.target.value);
        }}
        placeholder="Question"
        value={question}
      />
      {options.map((option, index) => (
        <Input
          dir="auto"
          key={index}
          maxLength={TEXT_LENGTHS.option}
          onChange={(event) => {
            const next = event.target.value;
            setOptions(options.map((old, at) => (at === index ? next : old)));
          }}
          placeholder={`Option ${String(index + 1)}`}
          value={option}
        />
      ))}
      {options.length < OPTION_COUNT.max ? (
        <Button
          disabled={isBusy}
          onClick={() => {
            setOptions([...options, ""]);
          }}
          type="button"
          variant="ghost"
        >
          Add an option
        </Button>
      ) : null}
      <Button
        disabled={
          isBusy ||
          question.trim() === "" ||
          options.filter((option) => option.trim() !== "").length < OPTION_COUNT.min
        }
        onClick={() => {
          void save();
        }}
        type="button"
      >
        Save vote
      </Button>
    </section>
  );
};

export const ScriptCard = ({
  characters,
  episodeId,
  isBusy,
  onChanged,
  savedScript: { idea, script },
}: ScriptCardProps) => {
  const [problem, setProblem] = useState("");
  /** Kept after a failure, because the episode keeps the idea of the script that is there. */
  const [lastWish, setLastWish] = useState<ScriptWishText>();
  const firstWish = lastWish ?? {
    ending: script?.ending ?? "question",
    idea: idea ?? "",
  };

  const nameOf = (speaker: string | null): string =>
    characters.find(({ id }) => id === speaker)?.name ?? NARRATOR_NAME;

  const write = async (wish: ScriptWishText): Promise<string> => {
    setLastWish(wish);
    return problemOf(await window.storypilot.scripts.start({ ...wish, episodeId }));
  };

  const approve = async (scriptId: string): Promise<void> => {
    setProblem(problemOf(await window.storypilot.scripts.approve({ episodeId, scriptId })));
    await onChanged();
  };

  const changeEnding = async (ending: EpisodeEnding): Promise<void> => {
    setProblem(problemOf(await window.storypilot.run("scripts.setEnding", { ending, episodeId })));
    await onChanged();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Script
          {script ? <ApprovalBadge approvedAt={script.approvedAt} /> : null}
        </CardTitle>
        <CardDescription>
          The script splits the episode into scenes, shots and spoken lines. Add the characters
          first.
        </CardDescription>
        {script ? (
          <CardAction>
            <FormDialogButton
              buttonText="Ask for changes"
              description="A new version is written, which needs your approval again. The words of a place or a look in the library are changed on the Places or Characters page."
              isDisabled={isBusy}
              title="Change the script"
              variant="ghost"
            >
              {(finish) => (
                <ChangeForm
                  isBusy={isBusy}
                  onSubmit={async (notes) =>
                    finish(problemOf(await window.storypilot.scripts.change({ episodeId, notes })))
                  }
                />
              )}
            </FormDialogButton>
            <FormDialogButton
              buttonText="Write again"
              description="The new script replaces this one."
              isDisabled={isBusy}
              title="Write a new script"
              variant="ghost"
            >
              {(finish) => (
                <ScriptForm
                  firstWish={firstWish}
                  isBusy={isBusy}
                  onSubmit={async (wish) => finish(await write(wish))}
                />
              )}
            </FormDialogButton>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-6">
        {script ? (
          <>
            <div className="max-w-56">
              <OptionField
                hint="Changing the ending keeps this script and withdraws its approval."
                label="Ending"
                onChange={(ending) => {
                  void changeEnding(ending);
                }}
                options={EPISODE_ENDINGS}
                titleOf={endingTitle}
                value={script.ending}
              />
            </div>
            <ScriptView
              characters={characters}
              isBusy={isBusy}
              nameOf={nameOf}
              onChanged={onChanged}
              script={script}
            />
            {script.ending === "question" ? (
              <VoteForm
                episodeId={episodeId}
                isBusy={isBusy}
                key={`${script.id}-${script.question}-${script.options.join("|")}`}
                onChanged={onChanged}
                onProblem={setProblem}
                script={script}
              />
            ) : null}
            {script.ending === "to_be_continued" ? (
              <ClosingForm
                episodeId={episodeId}
                isBusy={isBusy}
                key={`${script.id}-${script.teaser}`}
                onChanged={onChanged}
                onProblem={setProblem}
                script={script}
              />
            ) : null}
            <ProblemText problem={problem} />
            {script.approvedAt ? null : (
              <StickyActions>
                <Button
                  disabled={isBusy}
                  onClick={() => {
                    void approve(script.id);
                  }}
                >
                  Approve script
                </Button>
              </StickyActions>
            )}
          </>
        ) : (
          <ScriptForm firstWish={firstWish} isBusy={isBusy} onSubmit={write} />
        )}
      </CardContent>
    </Card>
  );
};
