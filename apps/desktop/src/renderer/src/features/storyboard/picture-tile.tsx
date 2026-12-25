import type { MenuAction } from "@/components/action-menu";
import { RemakeDialog } from "@/components/remake-dialog";
import { TitledPicture } from "@/components/titled-picture";
import type { StoryboardItem, StoryboardItemId } from "@packages/core/storyboard/storyboard";
import { Button } from "@packages/ui/components/button";

const QUESTIONS = {
  place: "The place as described, with no people and no text? Then you can approve it.",
  shot: "The right people, clothes and place, as described? Then you can approve it.",
} as const satisfies Record<StoryboardItem["kind"], string>;

const CHANGED_PLACE_QUESTION =
  "The same place after the change, with everything where it should be and no people? Then you can approve it.";

interface PictureTileProps {
  isBusy: boolean;
  isDrawing: boolean;
  item: StoryboardItem;
  onApprove: (id: StoryboardItemId, picture: string) => void;
  onDraw: (id: StoryboardItemId) => void;
  /** Returns the problem, or an empty text when the drawing started. */
  onRemake: (id: StoryboardItemId, note: string) => Promise<string>;
}

export const PictureTile = ({
  isBusy,
  isDrawing,
  item,
  onApprove,
  onDraw,
  onRemake,
}: PictureTileProps) => {
  const { approvedAt, description, id, kind, picture, source, title, waitingFor } = item;
  const changedFrom = kind === "place" ? source : null;
  const emptyText = isDrawing ? "Drawing now." : (waitingFor ?? "Not made yet.");

  const remake: MenuAction = {
    dialog: (control) => (
      <RemakeDialog
        control={control}
        isBusy={isBusy}
        onSubmit={(note) => onRemake(id, note)}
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
          actions={picture ? [remake] : []}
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
      {picture && waitingFor ? <p className="text-xs text-pretty">{waitingFor}</p> : null}
      {picture && !approvedAt ? (
        <Button
          className="mt-auto self-start"
          disabled={waitingFor !== null}
          onClick={() => {
            onApprove(id, picture);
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
          onClick={() => {
            onDraw(id);
          }}
          size="sm"
          variant="outline"
        >
          Make in Flow
        </Button>
      )}
    </li>
  );
};
