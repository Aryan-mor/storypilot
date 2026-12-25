import type { MenuAction } from "@/components/action-menu";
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
  isBusy: boolean;
  isDrawing: boolean;
  item: Omit<StoryboardItem, "id" | "isReady" | "newPicture">;
  onApprove: (picture: string) => void;
  onDraw: () => void;
  /** Returns the problem, or an empty text when the drawing started. */
  onRemake: (note: string) => Promise<string>;
}

export const PictureTile = ({
  actions = [],
  isBusy,
  isDrawing,
  item,
  onApprove,
  onDraw,
  onRemake,
}: PictureTileProps) => {
  const { approvedAt, description, isOutdated, kind, picture, source, title, waitingFor } = item;
  const changedFrom = kind === "place" ? source : null;
  const note =
    waitingFor ??
    (isOutdated ? `This was drawn from an older picture of "${source}". Make it again.` : "");
  const emptyText = isDrawing ? "Drawing now." : (waitingFor ?? "Not made yet.");

  const remake: MenuAction = {
    dialog: (control) => (
      <RemakeDialog
        control={control}
        isBusy={isBusy}
        onSubmit={onRemake}
        title={kind === "shot" ? title.toLowerCase() : `picture of ${title}`}
      />
    ),
    isDisabled: isBusy || waitingFor !== null,
    label: "Make again",
  };

  return (
    <li aria-label={title} className="flex flex-col gap-2">
      <div>
        <TitledPicture
          actions={picture ? [remake, ...actions] : actions}
          approvedAt={approvedAt}
          emptyText={emptyText}
          name={title}
          picture={picture}
          question={changedFrom ? CHANGED_PLACE_QUESTION : QUESTIONS[kind]}
          shape="tall"
          title={title}
        />
        {changedFrom ? (
          <p className="line-clamp-1 text-xs text-muted-foreground" title={changedFrom}>
            Made from: <bdi>{changedFrom}</bdi>
          </p>
        ) : null}
        <p className="line-clamp-2 text-xs text-pretty text-muted-foreground" title={description}>
          {description}
        </p>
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
        <Button
          className="mt-auto self-start"
          disabled={isBusy || waitingFor !== null}
          onClick={onDraw}
          size="sm"
          variant="outline"
        >
          Make in Flow
        </Button>
      )}
    </li>
  );
};
