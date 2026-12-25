import { FormDialogButton } from "@/components/form-dialog-button";
import { ProblemText } from "@/components/problem-text";
import { SavedPicture } from "@/components/saved-picture";
import { problemOf } from "@/lib/command-result";
import { useSaving } from "@/lib/use-saving";
import type { CommandOutput } from "@packages/core/commands";
import type { Problem } from "@packages/core/problem";
import { Button } from "@packages/ui/components/button";
import { Card, CardContent } from "@packages/ui/components/card";

interface Offer {
  id: string;
  name: string;
  picture: string;
  /** Which shots have to be drawn again. */
  shots: string;
  take: () => Promise<Problem | { ok: true }>;
  what: "outfit sheet" | "picture";
}

type Storyboard = CommandOutput<"storyboard.get">;

const listOffers = (episodeId: string, { people, places }: Storyboard): Offer[] => [
  ...people.flatMap(({ lookId, name, newPicture: picture }) =>
    picture
      ? [
          {
            id: lookId,
            name,
            picture,
            shots: `with ${name}`,
            take: () => window.storypilot.storyboard.takeSheet({ episodeId, lookId, picture }),
            what: "outfit sheet" as const,
          },
        ]
      : [],
  ),
  ...places.flatMap(({ id, newPicture: picture, title }) =>
    picture
      ? [
          {
            id,
            name: title,
            picture,
            shots: `in ${title}`,
            take: () => window.storypilot.storyboard.takePlace({ episodeId, itemId: id, picture }),
            what: "picture" as const,
          },
        ]
      : [],
  ),
];

interface TakeFormProps {
  buttonText: string;
  /** Returns the problem, or an empty text when it worked. */
  onSubmit: () => Promise<string>;
}

const TakeForm = ({ buttonText, onSubmit }: TakeFormProps) => {
  const { isSaving, problem, submit } = useSaving(onSubmit);
  return (
    <form className="space-y-4" onSubmit={submit}>
      <ProblemText problem={problem} />
      <Button disabled={isSaving} type="submit">
        {buttonText}
      </Button>
    </form>
  );
};

interface NewPictureNoticeProps {
  episodeId: string;
  isBusy: boolean;
  onChanged: () => Promise<void>;
  storyboard: Storyboard;
}

/** Offers the newer pictures of the library. The episode stays as it is until the user agrees. */
export const NewPictureNotice = ({
  episodeId,
  isBusy,
  onChanged,
  storyboard,
}: NewPictureNoticeProps) =>
  listOffers(episodeId, storyboard).map(({ id, name, picture, shots, take, what }) => {
    const title = `New ${what} of ${name}`;
    const buttonText = what === "picture" ? "Use the new picture" : "Use the new sheet";
    return (
      <Card className="py-4" key={id}>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 px-4">
          <p className="text-sm">
            <bdi>{name}</bdi> has a new {what}. This episode still uses the old one.
          </p>
          <FormDialogButton
            buttonText={buttonText}
            description={`You cannot undo this. The shots ${shots} in this episode have to be drawn and approved again.`}
            isDisabled={isBusy}
            title={title}
            variant="outline"
          >
            {(finish) => (
              <>
                <SavedPicture
                  alt={title}
                  className="max-h-[50vh] w-full object-contain"
                  name={picture}
                />
                <TakeForm
                  buttonText={buttonText}
                  onSubmit={async () => {
                    const result = await take();
                    await onChanged();
                    return finish(problemOf(result));
                  }}
                />
              </>
            )}
          </FormDialogButton>
        </CardContent>
      </Card>
    );
  });
