import { ConfirmForm } from "@/components/confirm-form";
import { FormDialogButton } from "@/components/form-dialog-button";
import { SavedPicture } from "@/components/saved-picture";
import { problemOf } from "@/lib/command-result";
import type { CommandOutput } from "@packages/core/commands";
import type { Problem } from "@packages/core/problem";
import { Card, CardContent } from "@packages/ui/components/card";

interface Offer {
  id: string;
  name: string;
  picture: string;
  /** Which shots have to be drawn again. */
  shots: string;
  take: () => Promise<Problem | { ok: true }>;
  what: "picture" | "sheet";
}

type Storyboard = CommandOutput<"storyboard.get">;

const listOffers = (episodeId: string, { people, places }: Storyboard): Offer[] => [
  ...people.flatMap(({ characterId, lookId, newPicture: picture, title }) =>
    picture
      ? [
          {
            id: lookId ?? characterId,
            name: title,
            picture,
            shots: `with ${title}`,
            take: () =>
              window.storypilot.storyboard.takeSheet({ characterId, episodeId, lookId, picture }),
            what: "sheet" as const,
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
}: NewPictureNoticeProps) => {
  // A main picture is drawn from the same sheets and places as the shots of its scene.
  const redrawn = storyboard.scenes.length > 0 ? "main pictures and shots" : "shots";
  return listOffers(episodeId, storyboard).map(({ id, name, picture, shots, take, what }) => {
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
            description={`You cannot undo this. The ${redrawn} ${shots} in this episode have to be drawn and approved again.`}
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
                <ConfirmForm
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
};
