import { useState } from "react";
import { ApprovalBadge } from "@/components/approval-badge";
import { FormDialogButton } from "@/components/form-dialog-button";
import { ProblemText } from "@/components/problem-text";
import { StickyActions } from "@/components/sticky-actions";
import { problemOf } from "@/lib/command-result";
import type { CommandOutput } from "@packages/core/commands";
import { languageDirection, languageName, type Language } from "@packages/db/episodes/languages";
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
import { Textarea } from "@packages/ui/components/textarea";
import { ChangeForm } from "./change-form";

type Version = NonNullable<CommandOutput<"scripts.getVersion">>;
type Script = NonNullable<CommandOutput<"scripts.get">["script"]>;

interface VersionCardProps {
  characters: readonly { id: string; name: string }[];
  episodeId: string;
  isBusy: boolean;
  language: Language;
  onChanged: () => Promise<void>;
  script: Script;
  version: Version | null;
}

type VersionChange = Partial<Pick<Version, "hook" | "options" | "question" | "teaser">> & {
  line?: { position: number; shotId: string; style: string; text: string };
};

/** Extra-language spoken lines, edited by the owner and approved in the app. */
export const VersionCard = ({
  characters,
  episodeId,
  isBusy,
  language,
  onChanged,
  script,
  version,
}: VersionCardProps) => {
  const [problem, setProblem] = useState("");
  const nameOf = (speaker: string | null): string =>
    characters.find(({ id }) => id === speaker)?.name ?? "Narrator";

  const shots = script.scenes.flatMap(({ shots: ofScene }) => ofScene);

  const save = async (change: VersionChange): Promise<void> => {
    if (!version) {
      return;
    }
    const { line } = change;
    const lines = version.lines.map((saved) =>
      saved.shotId === line?.shotId && saved.position === line.position
        ? { ...saved, style: line.style, text: line.text }
        : saved,
    );
    const result = await window.storypilot.run("scripts.saveVersion", {
      episodeId,
      hook: change.hook ?? version.hook,
      language,
      lines,
      options: script.ending === "question" ? [...(change.options ?? version.options)] : [],
      question: script.ending === "question" ? (change.question ?? version.question) : "",
      teaser: script.ending === "to_be_continued" ? (change.teaser ?? version.teaser) : "",
    });
    setProblem(problemOf(result));
    await onChanged();
  };

  /** Saves only when the text changed and is not empty, because an empty text cannot be saved. */
  const saveText = (before: string, next: string, change: (text: string) => VersionChange) => {
    const text = next.trim();
    if (text === "" || text === before) {
      return;
    }
    void save(change(text));
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {languageName(language)} lines
          {version ? <ApprovalBadge approvedAt={version.approvedAt} /> : null}
        </CardTitle>
        <CardDescription>
          Colloquial lines for this language. Pictures stay those of the source script. The owner
          reads and approves them here.
        </CardDescription>
        {script.approvedAt ? (
          <CardAction>
            <FormDialogButton
              buttonText={version ? "Write again" : "Write the lines"}
              description="The chat writes colloquial lines with the same shots and speakers."
              isDisabled={isBusy}
              title={`Write ${languageName(language)} lines`}
              variant="ghost"
            >
              {(finish) => (
                <ChangeForm
                  isBusy={isBusy}
                  onSubmit={async (notes) =>
                    finish(
                      problemOf(
                        await window.storypilot.scripts.rewriteVersion({
                          episodeId,
                          language,
                          notes,
                        }),
                      ),
                    )
                  }
                />
              )}
            </FormDialogButton>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-6">
        {version?.needsReview ? (
          <p className="text-sm font-medium">The source script changed. Read these lines again.</p>
        ) : null}
        {version ? (
          <>
            <section className="space-y-1">
              <h3 className="text-sm font-medium">Hook</h3>
              <p className="text-xs text-muted-foreground" dir="auto">
                {script.hook}
              </p>
              <Textarea
                defaultValue={version.hook}
                dir={languageDirection(language)}
                key={`hook-${version.hook}`}
                onBlur={(event) => {
                  saveText(version.hook, event.target.value, (hook) => ({ hook }));
                }}
              />
            </section>
            {shots.map((shot, shotIndex) => (
              <section className="space-y-2" key={shot.id}>
                <h3 className="text-sm font-medium">Shot {shotIndex + 1}</h3>
                {shot.lines.map((line, position) => {
                  const extra = version.lines.find(
                    (candidate) => candidate.shotId === shot.id && candidate.position === position,
                  );
                  const text = extra?.text ?? "";
                  const style = extra?.style ?? line.style;
                  return (
                    <div className="space-y-1" key={`${shot.id}-${String(position)}`}>
                      <p className="text-xs text-muted-foreground">
                        <bdi className="font-medium text-foreground">{nameOf(line.speaker)}</bdi>{" "}
                        <bdi dir="auto">{line.text}</bdi>
                      </p>
                      <Textarea
                        defaultValue={text}
                        dir={languageDirection(language)}
                        key={`text-${text}`}
                        onBlur={(event) => {
                          const next = event.target.value.trim();
                          if (next === "" || next === text) {
                            return;
                          }
                          void save({ line: { position, shotId: shot.id, style, text: next } });
                        }}
                      />
                      <Input
                        defaultValue={style}
                        key={`style-${style}`}
                        onBlur={(event) => {
                          const next = event.target.value.trim();
                          if (next === "" || next === style) {
                            return;
                          }
                          void save({ line: { position, shotId: shot.id, style: next, text } });
                        }}
                      />
                    </div>
                  );
                })}
              </section>
            ))}
            {script.ending === "to_be_continued" ? (
              <section className="space-y-1">
                <h3 className="text-sm font-medium">Closing teaser</h3>
                <p className="text-xs text-muted-foreground" dir="auto">
                  {script.teaser}
                </p>
                {version.teaser.trim() === "" ? (
                  <p className="text-sm font-medium">The closing teaser is missing.</p>
                ) : null}
                <Input
                  defaultValue={version.teaser}
                  dir="auto"
                  key={`teaser-${version.teaser}`}
                  onBlur={(event) => {
                    saveText(version.teaser, event.target.value, (teaser) => ({ teaser }));
                  }}
                />
              </section>
            ) : null}
            {script.ending === "question" ? (
              <section className="space-y-1">
                <h3 className="text-sm font-medium">Vote</h3>
                <p className="text-xs text-muted-foreground" dir="auto">
                  {script.question}
                </p>
                <Input
                  defaultValue={version.question}
                  dir={languageDirection(language)}
                  key={`question-${version.question}`}
                  onBlur={(event) => {
                    saveText(version.question, event.target.value, (question) => ({ question }));
                  }}
                />
                {script.options.map((sourceOption, index) => {
                  const option = version.options[index] ?? "";
                  return (
                    <div className="space-y-1" key={`${String(index)}-${option}`}>
                      <p className="text-xs text-muted-foreground" dir="auto">
                        {sourceOption}
                      </p>
                      <Input
                        defaultValue={option}
                        dir={languageDirection(language)}
                        onBlur={(event) => {
                          saveText(option, event.target.value, (next) => ({
                            options: script.options.map((_old, at) =>
                              at === index ? next : (version.options[at] ?? ""),
                            ),
                          }));
                        }}
                      />
                    </div>
                  );
                })}
              </section>
            ) : null}
            {version.approvedAt ? null : (
              <StickyActions>
                <ProblemText problem={problem} />
                <Button
                  disabled={isBusy}
                  onClick={() => {
                    void window.storypilot.scripts
                      .approveVersion({ episodeId, language })
                      .then(async (result) => {
                        setProblem(problemOf(result));
                        await onChanged();
                      });
                  }}
                >
                  Approve {languageName(language)} lines
                </Button>
              </StickyActions>
            )}
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            {script.approvedAt
              ? "Write the lines of this language. The pictures stay as they are."
              : "Approve the source script first."}
          </p>
        )}
        <ProblemText problem={problem} />
      </CardContent>
    </Card>
  );
};
