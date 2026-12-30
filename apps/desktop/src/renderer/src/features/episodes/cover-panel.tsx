import { useState } from "react";
import { choosePictureDialog } from "@/components/choose-picture-dialog";
import { FormDialogButton } from "@/components/form-dialog-button";
import { ProblemText } from "@/components/problem-text";
import { SavedPicture } from "@/components/saved-picture";
import { TextForm } from "@/components/text-form";
import { ZoomablePicture } from "@/components/zoomable-picture";
import { problemOf, toolProblemOf } from "@/lib/command-result";
import {
  MAX_COVER_EPISODE_LABEL_LENGTH,
  MAX_COVER_HOOK_LENGTH,
  MAX_COVER_TITLE_LENGTH,
} from "@packages/core/episode-covers/cover-limits";
import type { EpisodeCoverView } from "@packages/core/episode-covers/episode-cover-commands";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { Language } from "@packages/db/episodes/languages";
import { Badge } from "@packages/ui/components/badge";
import { Button } from "@packages/ui/components/button";

const TEXT_FIELDS = [
  {
    hint: 'Empty puts its default back, such as "Episode 3".',
    isOptional: true,
    label: "Episode label",
    maxLength: MAX_COVER_EPISODE_LABEL_LENGTH,
    name: "episodeLabel",
  },
  {
    hint: "Empty puts the episode's own title back.",
    isLong: true,
    isOptional: true,
    label: "Title",
    maxLength: MAX_COVER_TITLE_LENGTH,
    name: "title",
  },
  {
    hint: "Empty puts the script's hook back, or leaves it out.",
    isLong: true,
    isOptional: true,
    label: "Hook",
    maxLength: MAX_COVER_HOOK_LENGTH,
    name: "hook",
  },
] as const;

interface CoverPanelProps {
  episodeId: EpisodeId;
  isBusy: boolean;
  language: Language;
  onChanged: () => Promise<void>;
  saved: EpisodeCoverView;
}

/**
 * The background of the cover, its title, episode label and hook, and the finished cover made
 * from them. Every generic story can use it, in either language it is told in.
 */
export const CoverPanel = ({ episodeId, isBusy, language, onChanged, saved }: CoverPanelProps) => {
  const [actionProblem, setActionProblem] = useState("");
  const isWorking = saved.status === "working";
  const isBlocked = isBusy || isWorking;

  const generate = async (): Promise<void> => {
    setActionProblem(
      toolProblemOf(
        await window.storypilot.runTool("episodeCovers.generateBackground", {
          episodeId,
          language,
        }),
      ),
    );
    await onChanged();
  };

  const chooseDialog = choosePictureDialog({
    effect:
      "It becomes the background of the cover, rendered together with its texts. The cover then needs your approval again.",
    isBusy: isBlocked,
    name: "cover background",
    onChoose: async (bytes) => {
      const problem = problemOf(
        await window.storypilot.episodeCovers.uploadBackground({ bytes, episodeId, language }),
      );
      await onChanged();
      return problem;
    },
    shape: "tall",
  });

  const approve = async (): Promise<void> => {
    await window.storypilot.run("episodeCovers.approve", { episodeId, language });
    await onChanged();
  };

  return (
    <div className="grid gap-6 sm:grid-cols-2">
      <div className="space-y-2">
        <h3 className="text-sm font-medium">Background</h3>
        <div className="flex aspect-[9/16] w-full max-w-60 items-center justify-center overflow-hidden rounded-lg border bg-muted">
          {saved.background ? (
            <ZoomablePicture
              description="Does it fit the episode and leave room for its texts?"
              key={saved.background}
              name={saved.background}
              title="Cover background"
            />
          ) : (
            <p className="p-3 text-center text-xs text-pretty text-muted-foreground">
              Not chosen yet.
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button disabled={isBlocked} onClick={() => void generate()} size="sm" variant="outline">
            {saved.background ? "Generate again" : "Generate background"}
          </Button>
          <FormDialogButton
            {...chooseDialog}
            buttonText="Upload picture"
            isDisabled={isBlocked}
            variant="ghost"
          />
        </div>
        {isWorking ? (
          <p className="text-xs text-muted-foreground">Drawing the background now.</p>
        ) : null}
        <ProblemText problem={actionProblem} />
        {saved.status === "failed" ? <ProblemText problem={saved.problem ?? ""} /> : null}
      </div>
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-medium">Cover</h3>
          {saved.cover ? (
            <Badge className="px-1.5" variant={saved.approved ? "secondary" : "default"}>
              {saved.approved ? "Approved" : "Needs your approval"}
            </Badge>
          ) : null}
        </div>
        <div className="flex aspect-[9/16] w-full max-w-60 items-center justify-center overflow-hidden rounded-lg border bg-muted">
          {saved.cover ? (
            <SavedPicture alt="Finished cover" key={saved.cover} name={saved.cover} />
          ) : (
            <p className="p-3 text-center text-xs text-pretty text-muted-foreground">
              Made once the background and texts are ready.
            </p>
          )}
        </div>
        {saved.cover && !saved.approved ? (
          <Button onClick={() => void approve()} size="sm" variant="outline">
            Approve
          </Button>
        ) : null}
      </div>
      <div className="sm:col-span-2">
        <FormDialogButton
          buttonText="Edit texts"
          description="Leaving a text empty puts its default back. The cover is rendered again and needs your approval again."
          isDisabled={isBlocked}
          title="Edit cover texts"
          variant="outline"
        >
          {(finish) => (
            <TextForm
              fields={TEXT_FIELDS}
              firstText={{
                episodeLabel: saved.episodeLabel,
                hook: saved.hook,
                title: saved.title,
              }}
              onSubmit={async (text) => {
                const problem = toolProblemOf(
                  await window.storypilot.runTool("episodeCovers.setTexts", {
                    episodeId,
                    language,
                    ...text,
                  }),
                );
                await onChanged();
                return finish(problem);
              }}
              submitText="Save texts"
            />
          )}
        </FormDialogButton>
      </div>
    </div>
  );
};
