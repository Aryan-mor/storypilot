import type { MenuAction } from "@/components/action-menu";
import { choosePictureDialog, type ChoosePicture } from "@/components/choose-picture-dialog";
import { FormDialog } from "@/components/form-dialog";
import { FormDialogButton } from "@/components/form-dialog-button";
import { RemakeDialog } from "@/components/remake-dialog";
import { TitledPicture } from "@/components/titled-picture";
import type { StoryboardItem } from "@packages/core/storyboard/storyboard";
import { Button } from "@packages/ui/components/button";
import { drawBlockerOf } from "./picture-state";

const QUESTIONS = {
  place: "The place as described, with no people and no text? Then you can approve it.",
  scene: "Everybody in the right place, with the right face and clothes? Then you can approve it.",
  shot: "The right people, clothes and place, as described? Then you can approve it.",
} as const satisfies Record<StoryboardItem["kind"], string>;

const CHANGED_PLACE_QUESTION =
  "The same place after the change, with everything where it should be and no people? Then you can approve it.";

const dialogNameOf = (kind: StoryboardItem["kind"], title: string): string => {
  switch (kind) {
    case "place":
      return `picture of ${title}`;
    case "scene":
      return `main picture of ${title.toLowerCase()}`;
    case "shot":
      return title.toLowerCase();
  }
};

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
  const drawBlocker = drawBlockerOf(item);
  const outdated = isOutdated
    ? `This was drawn from an older picture of "${source}". Make it again.`
    : "";
  // An approved picture needs no drawing, so what only the drawing waits for is no news.
  const note = waitingFor ?? (outdated || (approvedAt ? null : drawBlocker));
  const emptyText = isDrawing ? "Drawing now." : (drawBlocker ?? "Not made yet.");

  const dialogName = dialogNameOf(kind, title);
  const isDrawBlocked = isBusy || drawBlocker !== null;
  // A picture of the user's own does not wait for what only the drawing needs.
  const isChooseBlocked = isBusy || waitingFor !== null;
  const chooseDialog = choosePictureDialog({ isBusy, name: dialogName, onChoose, shape: "tall" });
  const choose: MenuAction = {
    dialog: (control) => <FormDialog control={control} {...chooseDialog} />,
    isDisabled: isChooseBlocked,
    label: "Choose picture",
  };

  const remake: MenuAction = {
    dialog: (control) => (
      <RemakeDialog control={control} isBusy={isBusy} onSubmit={onRemake} title={dialogName} />
    ),
    isDisabled: isDrawBlocked,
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
          <Button disabled={isDrawBlocked} onClick={onDraw} size="sm" variant="outline">
            Make picture
          </Button>
          <FormDialogButton
            {...chooseDialog}
            buttonText="Choose"
            isDisabled={isChooseBlocked}
            variant="ghost"
          />
        </div>
      )}
    </li>
  );
};
