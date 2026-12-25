import { FormDialogButton } from "@/components/form-dialog-button";
import { ProblemText } from "@/components/problem-text";
import { SavedPicture } from "@/components/saved-picture";
import { problemOf } from "@/lib/command-result";
import { useSaving } from "@/lib/use-saving";
import type { CommandOutput } from "@packages/core/commands";
import { Button } from "@packages/ui/components/button";
import { Card, CardContent } from "@packages/ui/components/card";

interface TakeSheetFormProps {
  /** Returns the problem, or an empty text when it worked. */
  onSubmit: () => Promise<string>;
}

const TakeSheetForm = ({ onSubmit }: TakeSheetFormProps) => {
  const { isSaving, problem, submit } = useSaving(onSubmit);
  return (
    <form className="space-y-4" onSubmit={submit}>
      <ProblemText problem={problem} />
      <Button disabled={isSaving} type="submit">
        Use the new sheet
      </Button>
    </form>
  );
};

interface NewSheetNoticeProps {
  episodeId: string;
  isBusy: boolean;
  onChanged: () => Promise<void>;
  people: CommandOutput<"storyboard.get">["people"];
}

/** Offers the newer outfit sheets of the library. The episode stays as it is until the user agrees. */
export const NewSheetNotice = ({ episodeId, isBusy, onChanged, people }: NewSheetNoticeProps) =>
  people.map(({ lookId, name, newPicture }) =>
    newPicture ? (
      <Card className="py-4" key={lookId}>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 px-4">
          <p className="text-sm">
            <bdi>{name}</bdi> has a new outfit sheet. This episode still uses the old one.
          </p>
          <FormDialogButton
            buttonText="Use the new sheet"
            description={`You cannot undo this. The shots with ${name} in this episode have to be drawn and approved again.`}
            isDisabled={isBusy}
            title={`New outfit sheet of ${name}`}
            variant="outline"
          >
            {(finish) => (
              <>
                <SavedPicture
                  alt={`New outfit sheet of ${name}`}
                  className="max-h-[50vh] w-full object-contain"
                  name={newPicture}
                />
                <TakeSheetForm
                  onSubmit={async () => {
                    const input = { episodeId, lookId, picture: newPicture };
                    const result = await window.storypilot.storyboard.takeSheet(input);
                    await onChanged();
                    return finish(problemOf(result));
                  }}
                />
              </>
            )}
          </FormDialogButton>
        </CardContent>
      </Card>
    ) : null,
  );
