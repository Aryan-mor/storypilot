import { useState } from "react";
import { ApprovalBadge } from "@/components/approval-badge";
import { FormDialogButton } from "@/components/form-dialog-button";
import { ProblemText } from "@/components/problem-text";
import { StickyActions } from "@/components/sticky-actions";
import { problemOf } from "@/lib/command-result";
import type { CommandOutput } from "@packages/core/commands";
import { Button } from "@packages/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@packages/ui/components/card";
import { ChangeForm } from "./change-form";
import { ScriptForm, type ScriptWishText } from "./script-form";
import { ScriptView } from "./script-view";

const NARRATOR_NAME = "Narrator";

interface ScriptCardProps {
  characters: readonly { id: string; name: string }[];
  episodeId: string;
  isBusy: boolean;
  onChanged: () => Promise<void>;
  savedScript: CommandOutput<"scripts.get">;
}

export const ScriptCard = ({
  characters,
  episodeId,
  isBusy,
  onChanged,
  savedScript: { idea, language, script },
}: ScriptCardProps) => {
  const [problem, setProblem] = useState("");
  /** Kept after a failure, because the episode keeps the idea of the script that is there. */
  const [lastWish, setLastWish] = useState<ScriptWishText>();
  const firstWish = lastWish ?? { idea: idea ?? "", language: language ?? "fa" };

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
            <ScriptView nameOf={nameOf} script={script} />
            {script.approvedAt ? null : (
              <StickyActions>
                <ProblemText problem={problem} />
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
