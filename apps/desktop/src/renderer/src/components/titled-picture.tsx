import { Check } from "lucide-react";
import { ActionMenu, type MenuAction } from "./action-menu";
import { ApprovalBadge } from "./approval-badge";
import { ZoomablePicture } from "./zoomable-picture";

const SHAPES = { tall: "aspect-[9/16]", wide: "aspect-video" } as const;

interface TitledPictureProps {
  actions: readonly MenuAction[];
  approvedAt: Date | null;
  /** Shown while there is no picture. */
  emptyText: string;
  /** The title with everything that tells it apart from other pictures. */
  name: string;
  /** The file name in the pictures folder. */
  picture: string | null;
  /** What to judge in the large view. */
  question: string;
  shape: keyof typeof SHAPES;
  title: string;
}

/** The small picture of a tile, with its title, its approval and its menu. */
export const TitledPicture = ({
  actions,
  approvedAt,
  emptyText,
  name,
  picture,
  question,
  shape,
  title,
}: TitledPictureProps) => (
  <div className="space-y-1">
    <div
      className={`relative flex items-center justify-center overflow-hidden rounded-lg border bg-muted ${SHAPES[shape]}`}
    >
      {picture ? (
        <ZoomablePicture description={question} key={picture} name={picture} title={name} />
      ) : (
        <p className="p-3 text-center text-xs text-pretty text-muted-foreground">{emptyText}</p>
      )}
      {picture && !approvedAt ? (
        <div className="pointer-events-none absolute inset-x-1.5 top-1.5 flex">
          <ApprovalBadge approvedAt={null} />
        </div>
      ) : null}
    </div>
    <div className="flex h-8 items-center gap-1.5">
      <h3 className="min-w-0 text-sm font-medium" title={title}>
        <bdi className="block truncate text-left">{title}</bdi>
      </h3>
      {approvedAt ? (
        <span className="shrink-0 text-muted-foreground" title="Approved">
          <Check aria-hidden className="size-3.5" />
          <span className="sr-only">Approved</span>
        </span>
      ) : null}
      {actions.length > 0 ? (
        <div className="ms-auto -me-1.5 shrink-0">
          <ActionMenu actions={actions} name={name} />
        </div>
      ) : null}
    </div>
  </div>
);
