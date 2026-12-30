import type { Computer } from "./computer";

/** One video to make from one picture. */
export interface TakeJob {
  /** The sound file that the lips follow. Left out, the model makes the sound itself. */
  audio?: string | undefined;
  /** From `framesFor`. */
  frames: number;
  /** The file of the picture that the video starts with. */
  picture: string;
  prompt: string;
  /** Another seed gives another video of the same shot. */
  seed: number;
}

export type TakeProgress =
  | { reason: string; step: "waiting" }
  | {
      /** How far it is, from 0 to 1. */
      share: number;
      step: "loading" | "moving" | "refining" | "saving";
    };

export interface MakeOptions {
  /** An empty folder for everything that the job writes. The caller removes it. */
  folder: string;
  /** The file that gets what the engine says. */
  log: string;
  onProgress: (progress: TakeProgress) => void;
  /** Ends the engine and everything that it started. */
  signal: AbortSignal;
}

export interface TakeFile {
  file: string;
  frames: number;
}

export type EngineState =
  | { computer: Computer; problem: string; state: "broken" }
  | { computer: Computer; state: "ready"; warnings: readonly string[] };

/** Makes short videos on this computer. */
export interface VideoEngine {
  /** Whether this computer and the installed engine can make a video. */
  check: () => Promise<EngineState>;
  /** Waits until the computer is free. Rejects unless the finished video is what was asked for. */
  make: (job: TakeJob, options: MakeOptions) => Promise<TakeFile>;
}
