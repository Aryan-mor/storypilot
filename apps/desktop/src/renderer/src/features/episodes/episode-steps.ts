import type { CommandOutput } from "@packages/core/commands";
import type { EpisodeCoverView } from "@packages/core/episode-covers/episode-cover-commands";
import { isPartReady } from "@packages/core/voice/part-ready";
import type { PostState } from "../../../../shared/publish";
import type { VideoState } from "../../../../shared/video";

export const STEP_IDS = [
  "characters",
  "script",
  "places",
  "shots",
  "voice",
  "video",
  "cover",
  "publish",
] as const;
export type StepId = (typeof STEP_IDS)[number];

/** How far one step of an episode is. Done counts what the user approved. */
export interface Step {
  done: number;
  id: StepId;
  title: string;
  total: number;
}

interface EpisodeParts {
  cover: EpisodeCoverView | undefined;
  posts: readonly { state: PostState }[];
  script: { approvedAt: Date | string | null } | null;
  storyboard: CommandOutput<"storyboard.get">;
  video: VideoState["video"];
  voiceParts: CommandOutput<"voice.get">;
}

const ready = (items: readonly { isReady: boolean }[]): number =>
  items.filter(({ isReady }) => isReady).length;

export const episodeSteps = ({
  cover,
  posts,
  script,
  storyboard,
  video,
  voiceParts,
}: EpisodeParts): Step[] => [
  {
    done: ready(storyboard.people),
    id: "characters",
    title: "Characters",
    total: storyboard.people.length,
  },
  { done: script?.approvedAt ? 1 : 0, id: "script", title: "Script", total: script ? 1 : 0 },
  {
    done: ready(storyboard.places),
    id: "places",
    title: "Places",
    total: storyboard.places.length,
  },
  { done: ready(storyboard.shots), id: "shots", title: "Shots", total: storyboard.shots.length },
  {
    done: voiceParts.filter(isPartReady).length,
    id: "voice",
    title: "Voice",
    total: voiceParts.length,
  },
  { done: video?.isCurrent ? 1 : 0, id: "video", title: "Video", total: 1 },
  { done: cover?.approved ? 1 : 0, id: "cover", title: "Cover", total: 1 },
  {
    done: posts.some(({ state }) => state === "waiting" || state === "posted") ? 1 : 0,
    id: "publish",
    title: "Publish",
    total: 1,
  },
];

export const isDone = ({ done, total }: Step): boolean => total > 0 && done === total;

/** The first step that needs the user. An episode can do without characters. */
export const firstOpenStep = (steps: readonly Step[]): StepId => {
  const hasScript = steps.some(({ id, total }) => id === "script" && total > 0);
  const open = steps.find((step) => !isDone(step) && !(step.total === 0 && hasScript));
  return open?.id ?? "publish";
};
