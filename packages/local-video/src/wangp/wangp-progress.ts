import type { TakeProgress } from "../engine";

type Moving = Exclude<TakeProgress, { step: "waiting" }>;

interface Phase {
  /** The share of the whole video that is done when this phase starts and ends, as measured. */
  from: number;
  label: RegExp;
  step: Moving["step"];
  to: number;
}

const PHASES: readonly Phase[] = [
  { from: 0.02, label: /Loading/, step: "loading", to: 0.13 },
  { from: 0.13, label: /Encoding Text Prompt/, step: "loading", to: 0.2 },
  { from: 0.2, label: /Denoising First Phase/, step: "moving", to: 0.45 },
  { from: 0.45, label: /Denoising Second Phase/, step: "refining", to: 0.78 },
  { from: 0.78, label: /VAE Decoding/, step: "saving", to: 0.96 },
  { from: 0.96, label: /Saving File/, step: "saving", to: 0.99 },
];
const SECOND_PHASE = 3;
const STATUS = /^\s*\[(\d+)\/(\d+)\]\s*(.+)$/;

/** Also shown after the first phase, long before the picture is decoded. */
const isTooEarly = (phase: number, reached: number): boolean =>
  phase > SECOND_PHASE && reached < SECOND_PHASE;

/** Reads the status lines of WanGP. What it returns for one video never goes back. */
export const createProgressReader = (): ((line: string) => Moving | undefined) => {
  let reached = 0;
  let shown = 0;
  return (line) => {
    const [, done, total, text = ""] = STATUS.exec(line) ?? [];
    const index = PHASES.findIndex(({ label }) => label.test(text));
    const phase = PHASES[index];
    if (!phase || index < reached || isTooEarly(index, reached)) {
      return undefined;
    }
    reached = index;
    const { from, step, to } = phase;
    const part = Number(total) > 0 ? Number(done) / Number(total) : 0;
    shown = Math.max(shown, from + (to - from) * Math.min(1, part));
    return { share: shown, step };
  };
};

const FAILURE = /^\s*\[(?:ERROR|SKIP)\]\s*(?:Task \d+ failed validation: )?(.+)$/;

/** What WanGP says went wrong. It can end without a failure even then. */
export const findFailure = (line: string): string | undefined => FAILURE.exec(line)?.[1]?.trim();
