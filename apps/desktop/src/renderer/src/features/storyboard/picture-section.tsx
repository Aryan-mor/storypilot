import { StickyActions } from "@/components/sticky-actions";
import type { StoryboardItem, StoryboardItemId } from "@packages/core/storyboard/storyboard";
import { Button } from "@packages/ui/components/button";
import type { QueueState } from "../../../../shared/storyboard";
import { PictureTile } from "./picture-tile";

interface SeenPicture {
  itemId: StoryboardItemId;
  picture: string;
}

const isDrawable = ({ picture, waitingFor }: StoryboardItem): boolean =>
  picture === null && waitingFor === null;

/** What waits for approval, once everything that can be drawn now is there. */
const toApprove = (items: readonly StoryboardItem[]): SeenPicture[] =>
  items.some(isDrawable)
    ? []
    : items.flatMap(({ approvedAt, id, picture, waitingFor }) =>
        picture && !approvedAt && waitingFor === null ? [{ itemId: id, picture }] : [],
      );

interface Group {
  items: StoryboardItem[];
  /** The place that the shots are drawn in. Places are not grouped. */
  name: string | null;
}

/** Shots that follow each other in one place, so the numbers stay in order. */
const toGroups = (items: readonly StoryboardItem[]): Group[] => {
  const groups: Group[] = [];
  for (const item of items) {
    const name = item.kind === "shot" ? item.source : null;
    const last = groups.at(-1);
    if (last?.name === name) {
      last.items.push(item);
    } else {
      groups.push({ items: [item], name });
    }
  }
  return groups;
};

interface PictureSectionProps {
  description: string;
  isBusy: boolean;
  items: readonly StoryboardItem[];
  onApprove: (pictures: SeenPicture[]) => void;
  onDraw: (itemId: StoryboardItemId) => void;
  onDrawMissing: () => void;
  onRemake: (itemId: StoryboardItemId, note: string) => Promise<string>;
  queue: QueueState;
  title: string;
}

export const PictureSection = ({
  description,
  isBusy,
  items,
  onApprove,
  onDraw,
  onDrawMissing,
  onRemake,
  queue,
  title,
}: PictureSectionProps) => {
  const missing = items.filter(({ picture }) => picture === null);
  const canDraw = missing.some(isDrawable);
  const waiting = canDraw ? undefined : missing[0]?.waitingFor;
  const unapproved = toApprove(items);

  return (
    <section aria-label={title} className="space-y-4">
      <div className="flex min-h-8 items-center justify-between gap-6">
        <p className="text-sm text-pretty text-muted-foreground">{description}</p>
        {missing.length > 0 ? (
          <Button
            className="shrink-0"
            disabled={isBusy || !canDraw}
            onClick={onDrawMissing}
            size="sm"
            title={waiting ?? undefined}
            variant="outline"
          >
            Make all in Flow
          </Button>
        ) : null}
      </div>
      {waiting ? <p className="text-xs text-muted-foreground">{waiting}</p> : null}
      {toGroups(items).map((group) => (
        <div className="space-y-2" key={group.items[0]?.id}>
          {group.name ? (
            <h2 className="text-xs font-medium text-muted-foreground">
              <bdi>{group.name}</bdi>
            </h2>
          ) : null}
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-x-3 gap-y-5">
            {group.items.map((item) => (
              <PictureTile
                isBusy={isBusy}
                isDrawing={queue.state === "drawing" && queue.itemId === item.id}
                item={item}
                key={item.id}
                onApprove={(itemId, picture) => {
                  onApprove([{ itemId, picture }]);
                }}
                onDraw={onDraw}
                onRemake={onRemake}
              />
            ))}
          </ul>
        </div>
      ))}
      {unapproved.length > 0 ? (
        <StickyActions>
          <Button
            onClick={() => {
              onApprove(unapproved);
            }}
          >
            Approve all
          </Button>
        </StickyActions>
      ) : null}
    </section>
  );
};
