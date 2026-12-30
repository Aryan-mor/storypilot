import type { Problem } from "@packages/core/problem";
import type { LocalVideoState } from "@packages/local-video/engine-link";

export type { LocalVideoState } from "@packages/local-video/engine-link";

export type LocalVideoResult = Problem | { ok: true; state: LocalVideoState };

/** Not commands, because the chosen folder is a program that StoryPilot then runs. */
export interface LocalVideoApi {
  /** The user picks the folder in a dialog of the system, so the UI never sends a path. */
  chooseFolder: () => Promise<LocalVideoResult>;
  /** Puts the newest log on the clipboard. False when nothing was made yet. */
  copyLog: () => Promise<boolean>;
  forgetFolder: () => Promise<LocalVideoResult>;
  read: () => Promise<LocalVideoState>;
}
