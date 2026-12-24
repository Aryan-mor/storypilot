import { useState } from "react";
import { FormDialog } from "@/components/form-dialog";
import { ProblemText } from "@/components/problem-text";
import { ChatProgress } from "@/features/chat/chat-progress";
import { problemOf } from "@/lib/command-result";
import type { CommandOutput } from "@packages/core/commands";
import { Badge } from "@packages/ui/components/badge";
import { Button } from "@packages/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@packages/ui/components/card";
import type { ChatState } from "../../../../shared/chat";
import { ChangeForm } from "./change-form";
import { ScriptForm, type ScriptWishText } from "./script-form";
import { ScriptView } from "./script-view";

const NARRATOR_NAME = "Narrator";

interface ScriptCardProps {
  characters: readonly { id: string; name: string }[];
  chat: ChatState;
  isBusy: boolean;
  onChanged: () => Promise<void>;
  savedScript: CommandOutput<"scripts.get">;
  storyId: string;
}

export const ScriptCard = ({
  characters,
  chat,
  isBusy,
  onChanged,
  savedScript: { idea, language, script },
  storyId,
}: ScriptCardProps) => {
  const [problem, setProblem] = useState("");
  /** Kept after a failure, because the story keeps the idea of the script that is there. */
  const [lastWish, setLastWish] = useState<ScriptWishText>();
  const firstWish = lastWish ?? { idea: idea ?? "", language: language ?? "fa" };

  const nameOf = (speaker: string | null): string =>
    characters.find(({ id }) => id === speaker)?.name ?? NARRATOR_NAME;

  const write = async (wish: ScriptWishText): Promise<string> => {
    setLastWish(wish);
    return problemOf(await window.storypilot.scripts.start({ ...wish, storyId }));
  };

  const approve = async (scriptId: string): Promise<void> => {
    setProblem(problemOf(await window.storypilot.scripts.approve({ scriptId, storyId })));
    await onChanged();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Script
          {script ? (
            <Badge variant={script.approvedAt ? "secondary" : "default"}>
              {script.approvedAt ? "Approved" : "Needs your approval"}
            </Badge>
          ) : null}
        </CardTitle>
        <CardDescription>
          Gemini splits the story into scenes, shots and spoken lines. Add the characters first.
        </CardDescription>
        {script ? (
          <CardAction>
            <FormDialog
              buttonText="Ask for changes"
              description="Gemini writes a new version, which needs your approval again."
              title="Change the script"
            >
              {(finish) => (
                <ChangeForm
                  isBusy={isBusy}
                  onSubmit={async (notes) =>
                    finish(problemOf(await window.storypilot.scripts.change({ notes, storyId })))
                  }
                />
              )}
            </FormDialog>
            <FormDialog
              buttonText="Write again"
              description="The new script replaces this one."
              title="Write a new script"
            >
              {(finish) => (
                <ScriptForm
                  firstWish={firstWish}
                  isBusy={isBusy}
                  onSubmit={async (wish) => finish(await write(wish))}
                />
              )}
            </FormDialog>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-6">
        <ChatProgress state={chat} storyId={storyId} />
        {script ? (
          <>
            <ScriptView nameOf={nameOf} script={script} />
            <ProblemText problem={problem} />
            {script.approvedAt ? null : (
              <Button
                disabled={isBusy}
                onClick={() => {
                  void approve(script.id);
                }}
              >
                Approve script
              </Button>
            )}
          </>
        ) : (
          <ScriptForm firstWish={firstWish} isBusy={isBusy} onSubmit={write} />
        )}
      </CardContent>
    </Card>
  );
};
