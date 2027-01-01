import type { StoryboardItem, StoryboardItemId } from "@packages/core/storyboard/storyboard";

export interface SeenPicture {
  itemId: StoryboardItemId;
  picture: string;
}

/** Why the picture cannot be drawn now, or null when it can. */
export const drawBlockerOf = ({
  drawWaitingFor,
  waitingFor,
}: Pick<StoryboardItem, "drawWaitingFor" | "waitingFor">): string | null =>
  waitingFor ?? drawWaitingFor;

export const isMissing = ({ isOutdated, picture }: StoryboardItem): boolean =>
  picture === null || isOutdated;

export const isDrawable = (item: StoryboardItem): boolean =>
  isMissing(item) && drawBlockerOf(item) === null;

/** What waits for approval, once everything that can be drawn now is there. */
export const toApprove = (items: readonly StoryboardItem[]): SeenPicture[] =>
  items.some(isDrawable)
    ? []
    : items.flatMap(({ approvedAt, id, picture, waitingFor }) =>
        picture && !approvedAt && waitingFor === null ? [{ itemId: id, picture }] : [],
      );
