import { ApprovalBadge } from "@/components/approval-badge";
import { RemakeDialog } from "@/components/remake-dialog";
import { ZoomablePicture } from "@/components/zoomable-picture";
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

  return (
    <li aria-label={title} className="flex flex-col gap-2">
      <div className="space-y-1">
        <h4 className="truncate text-sm font-medium" title={title}>
          <bdi>{title}</bdi>
        </h4>
        {/* Keeps its height without a badge, so the pictures of a row stay in line. */}
        <div className="h-6">{picture ? <ApprovalBadge approvedAt={approvedAt} /> : null}</div>
      </div>
      <div className="flex aspect-[9/16] items-center justify-center overflow-hidden rounded-lg border bg-muted">
        {picture ? (
          <ZoomablePicture
            description={changedFrom ? CHANGED_PLACE_QUESTION : QUESTIONS[kind]}
            key={picture}
            name={picture}
            title={title}
          />
        ) : (
          <p className="p-4 text-center text-sm text-pretty text-muted-foreground">{emptyText}</p>
        )}
      </div>
      {changedFrom ? (
        <p className="text-xs font-medium">
          Made from: <bdi>{changedFrom}</bdi>
        </p>
      ) : null}
      <p className="line-clamp-3 text-xs text-pretty text-muted-foreground" title={description}>
        {description}
      </p>
      <div className="mt-auto flex flex-wrap gap-2">
        {picture && !approvedAt ? (
          <Button
            disabled={waitingFor !== null}
            onClick={() => {
              onApprove(id, picture);
            }}
            size="sm"
          >
            Approve
          </Button>
        ) : null}
        {picture ? (
          <RemakeDialog
            isBusy={isBusy}
            isDisabled={isBusy || waitingFor !== null}
            onSubmit={(note) => onRemake(id, note)}
            title={kind === "shot" ? title.toLowerCase() : `picture of ${title}`}
            tooltip={waitingFor ?? undefined}
          />
        ) : (
          <Button
            disabled={isBusy || waitingFor !== null}
            onClick={() => {
              onDraw(id);
            }}
            size="sm"
            title={waitingFor ?? undefined}
            variant="outline"
          >
            Make in Flow
          </Button>
        )}
      </div>
    </li>
  );
};
