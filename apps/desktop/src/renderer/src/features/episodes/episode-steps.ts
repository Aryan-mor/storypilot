import type { CommandOutput } from "@packages/core/commands";
import { isPartReady } from "@packages/core/voice/part-ready";
import type { Language } from "@packages/db/episodes/languages";
import type { Visuals } from "@packages/db/episodes/visuals";
import type { PostState } from "../../../../shared/publish";
import type { ShotTakeState } from "../../../../shared/takes";
import type { VideoState } from "../../../../shared/video";

export const STEP_IDS = [
  "characters",
  "script",
  "places",
  "scenes",
  "shots",
  "voice",
  "takes",
  "video",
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
  posts: readonly { state: PostState }[];
  script: { approvedAt: Date | string | null } | null;
  spokenIn: Language;
  storyboard: CommandOutput<"storyboard.get">;
  takes: readonly ShotTakeState[];
  video: VideoState["video"];
  visuals: Visuals;
  voiceParts: CommandOutput<"voice.get">;
}

const ready = (items: readonly { isReady: boolean }[]): number =>
  items.filter(({ isReady }) => isReady).length;

const takeProgress = (takes: readonly ShotTakeState[], spokenIn: Language) => {
  const needed = takes.filter(({ kind }) => kind !== "picture");
  const done = needed.filter(({ kind, versions }) => {
    const version =
      kind === "shared"
        ? versions.find((candidate) => candidate.language === null)
        : versions.find((candidate) => candidate.language === spokenIn);
    return version?.approvedTake !== null;
  }).length;
  return { done, total: needed.length };
};

export const episodeSteps = ({
  posts,
  script,
  spokenIn,
  storyboard,
  takes,
  video,
  visuals,
  voiceParts,
}: EpisodeParts): Step[] => {
  const takesCount = takeProgress(takes, spokenIn);
  return [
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
    ...(storyboard.scenes.length > 0
      ? [
          {
            done: ready(storyboard.scenes),
            id: "scenes" as const,
            title: "Main pictures",
            total: storyboard.scenes.length,
          },
        ]
      : []),
    { done: ready(storyboard.shots), id: "shots", title: "Shots", total: storyboard.shots.length },
    {
      done: voiceParts.filter(isPartReady).length,
      id: "voice",
      title: "Voice",
      total: voiceParts.length,
    },
    ...(visuals === "video"
      ? [
          {
            done: takesCount.done,
            id: "takes" as const,
            title: "Shot videos",
            total: takesCount.total,
          },
        ]
      : []),
    { done: video?.isCurrent ? 1 : 0, id: "video", title: "Video", total: 1 },
    {
      done: posts.some(({ state }) => state === "waiting" || state === "posted") ? 1 : 0,
      id: "publish",
      title: "Publish",
      total: 1,
    },
  ];
};

export const isDone = ({ done, total }: Step): boolean => total > 0 && done === total;

/** The first step that needs the user. An episode can do without characters. */
export const firstOpenStep = (steps: readonly Step[]): StepId => {
  const hasScript = steps.some(({ id, total }) => id === "script" && total > 0);
  const open = steps.find((step) => !isDone(step) && !(step.total === 0 && hasScript));
  return open?.id ?? "publish";
};
