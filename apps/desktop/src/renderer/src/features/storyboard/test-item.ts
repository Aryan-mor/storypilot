import type { StoryboardItem } from "@packages/core/storyboard/storyboard";
import { sceneIdSchema } from "@packages/db/scripts/script-id";

/** A shot with nothing drawn and nothing to wait for. Only for tests, because it brings in Zod. */
export const testItem = (change: Partial<StoryboardItem> = {}): StoryboardItem => ({
  approvedAt: null,
  description: "",
  drawWaitingFor: null,
  id: sceneIdSchema.parse("00000000-0000-4000-8000-000000000001"),
  isOutdated: false,
  isReady: false,
  kind: "shot",
  newPicture: null,
  picture: null,
  source: null,
  title: "Shot 1",
  waitingFor: null,
  ...change,
});
