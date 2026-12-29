import type { MenuAction } from "@/components/action-menu";
import { choosePictureDialog, type ChoosePicture } from "@/components/choose-picture-dialog";
import { FormDialog } from "@/components/form-dialog";
import { FormDialogButton } from "@/components/form-dialog-button";
import { RemakeDialog } from "@/components/remake-dialog";
import { TitledPicture } from "@/components/titled-picture";
import type { StoryboardItem } from "@packages/core/storyboard/storyboard";
import { Button } from "@packages/ui/components/button";

const QUESTIONS = {
  place: "The place as described, with no people and no text? Then you can approve it.",
  shot: "The right people, clothes and place, as described? Then you can approve it.",
} as const satisfies Record<StoryboardItem["kind"], string>;

const CHANGED_PLACE_QUESTION =
  "The same place after the change, with everything where it should be and no people? Then you can approve it.";

interface PictureTileProps {
  /** What the user can do besides making the picture again. */
  actions?: readonly MenuAction[];
  /** False where the page says it beside the picture. */
  hasWords?: boolean;
  isBusy: boolean;
  isDrawing: boolean;
  item: Omit<StoryboardItem, "id" | "isReady" | "newPicture">;
  /** A short line under the picture, such as the world of a place in the library. */
  label?: string;
  onApprove: (picture: string) => void;
  onChoose: ChoosePicture;
  onDraw: () => void;
  /** Returns the problem, or an empty text when the drawing started. */
  onRemake: (note: string) => Promise<string>;
}

export const PictureTile = ({
  actions = [],
  hasWords = true,
  isBusy,
  isDrawing,
  item,
  label,
  onApprove,
  onChoose,
  onDraw,
  onRemake,
}: PictureTileProps) => {
  const { approvedAt, description, isOutdated, kind, picture, source, title, waitingFor } = item;
  const changedFrom = kind === "place" ? source : null;
  const note =
    waitingFor ??
    (isOutdated ? `This was drawn from an older picture of "${source}". Make it again.` : "");
  const emptyText = isDrawing ? "Drawing now." : (waitingFor ?? "Not made yet.");

  const dialogName = kind === "shot" ? title.toLowerCase() : `picture of ${title}`;
  const isBlocked = isBusy || waitingFor !== null;
  const chooseDialog = choosePictureDialog({ isBusy, name: dialogName, onChoose, shape: "tall" });
  const choose: MenuAction = {
    dialog: (control) => <FormDialog control={control} {...chooseDialog} />,
    isDisabled: isBlocked,
    label: "Choose picture",
  };

  const remake: MenuAction = {
    dialog: (control) => (
      <RemakeDialog control={control} isBusy={isBusy} onSubmit={onRemake} title={dialogName} />
    ),
    isDisabled: isBlocked,
    label: "Make again",
  };

  return (
    <li aria-label={title} className="flex flex-col gap-2">
      <div>
        <TitledPicture
          actions={picture ? [remake, choose, ...actions] : actions}
          approvedAt={approvedAt}
          emptyText={emptyText}
          name={title}
          picture={picture}
          question={changedFrom ? CHANGED_PLACE_QUESTION : QUESTIONS[kind]}
          shape="tall"
          title={title}
        />
        {label ? <p className="text-xs text-muted-foreground">{label}</p> : null}
        {hasWords && changedFrom ? (
          <p className="line-clamp-1 text-xs text-muted-foreground" title={changedFrom}>
            Made from: <bdi>{changedFrom}</bdi>
          </p>
        ) : null}
        {hasWords ? (
          <p className="line-clamp-2 text-xs text-pretty text-muted-foreground" title={description}>
            {description}
          </p>
        ) : null}
      </div>
      {/* Without a picture, the reason stands in its place. */}
      {picture && note ? <p className="text-xs text-pretty">{note}</p> : null}
      {picture && !approvedAt ? (
        <Button
          className="mt-auto self-start"
          disabled={waitingFor !== null || isOutdated}
          onClick={() => {
            onApprove(picture);
          }}
          size="sm"
          variant="outline"
        >
          Approve
        </Button>
      ) : null}
      {picture ? null : (
        <div className="mt-auto flex flex-wrap gap-2">
          <Button disabled={isBlocked} onClick={onDraw} size="sm" variant="outline">
            Make picture
          </Button>
          <FormDialogButton
            {...chooseDialog}
            buttonText="Choose"
            isDisabled={isBlocked}
            variant="ghost"
          />
        </div>
      )}
    </li>
  );
};
