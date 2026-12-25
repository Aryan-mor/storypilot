import type { CommandOutput } from "@packages/core/commands";

export const STEP_IDS = ["characters", "script", "places", "shots"] as const;
export type StepId = (typeof STEP_IDS)[number];

/** How far one step of an episode is. Done counts what the user approved. */
export interface Step {
  done: number;
  id: StepId;
  title: string;
  total: number;
}

interface EpisodeParts {
  characters: CommandOutput<"characters.list">;
  script: CommandOutput<"scripts.get">["script"];
  storyboard: CommandOutput<"storyboard.get">;
}

const approved = (items: readonly { approvedAt: Date | null }[]): number =>
  items.filter(({ approvedAt }) => approvedAt !== null).length;

const hasOutfit = ({ sheets }: CommandOutput<"characters.list">[number]): boolean =>
  sheets.some(({ approvedAt, kind }) => kind === "outfit" && approvedAt !== null);

export const episodeSteps = ({ characters, script, storyboard }: EpisodeParts): Step[] => [
  {
    done: characters.filter(hasOutfit).length,
    id: "characters",
    title: "Characters",
    total: characters.length,
  },
  { done: script?.approvedAt ? 1 : 0, id: "script", title: "Script", total: script ? 1 : 0 },
  {
    done: approved(storyboard.places),
    id: "places",
    title: "Places",
    total: storyboard.places.length,
  },
  { done: approved(storyboard.shots), id: "shots", title: "Shots", total: storyboard.shots.length },
];

export const isDone = ({ done, total }: Step): boolean => total > 0 && done === total;

/** The first step that needs the user. An episode can do without characters. */
export const firstOpenStep = (steps: readonly Step[]): StepId => {
  const hasScript = steps.some(({ id, total }) => id === "script" && total > 0);
  const open = steps.find((step) => !isDone(step) && !(step.total === 0 && hasScript));
  return open?.id ?? "shots";
};
