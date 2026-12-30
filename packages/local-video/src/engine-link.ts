import { existsSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { VideoEngine } from "./engine";

const folderSchema = z.string().min(1).nullable();

export const engineSettingsSchema = z.object({
  /** Null while no engine is chosen. */
  folder: folderSchema,
  /** Stays when another engine is chosen, because the saved videos are in it. */
  takesFolder: folderSchema,
});
export type EngineSettings = z.infer<typeof engineSettingsSchema>;

export const NO_ENGINE: EngineSettings = { folder: null, takesFolder: null };

const TAKES_FOLDER = "storypilot-takes";

export type LocalVideoState =
  | { card: string; folder: string; state: "ready"; warnings: readonly string[] }
  | { folder: string; problem: string; state: "broken" }
  | { state: "notConnected" };

export interface ConnectedEngine {
  engine: VideoEngine;
  /** Where its videos are kept, on the same drive as the engine. */
  takesFolder: string;
}

export interface EngineLink {
  /** Throws why this folder cannot be used, and then keeps the one from before. */
  choose: (folder: string) => Promise<LocalVideoState>;
  /** Undefined until the user chose a folder. */
  current: () => ConnectedEngine | undefined;
  /** The program and the videos stay where they are. */
  forget: () => void;
  read: () => Promise<LocalVideoState>;
}

interface EngineLinkOptions {
  createEngine: (folder: string) => VideoEngine;
  store: { read: () => EngineSettings; write: (settings: EngineSettings) => void };
}

const lookAt = async (engine: VideoEngine, folder: string): Promise<LocalVideoState> => {
  const state = await engine.check();
  return state.state === "ready"
    ? {
        card: state.computer.card?.name ?? "",
        folder,
        state: "ready",
        warnings: state.warnings,
      }
    : { folder, problem: state.problem, state: "broken" };
};

/** Remembers which engine the user chose, and looks at it again each time. */
export const createEngineLink = ({ createEngine, store }: EngineLinkOptions): EngineLink => ({
  choose: async (folder) => {
    const state = await lookAt(createEngine(folder), folder);
    if (state.state === "broken") {
      throw new Error(state.problem);
    }
    const { takesFolder } = store.read();
    const isKept = takesFolder !== null && existsSync(takesFolder);
    store.write({
      folder,
      takesFolder: isKept ? takesFolder : path.join(path.dirname(folder), TAKES_FOLDER),
    });
    return state;
  },
  current: () => {
    const { folder, takesFolder } = store.read();
    return folder === null || takesFolder === null
      ? undefined
      : { engine: createEngine(folder), takesFolder };
  },
  forget: () => {
    store.write({ ...store.read(), folder: null });
  },
  read: async () => {
    const { folder } = store.read();
    return folder === null ? { state: "notConnected" } : lookAt(createEngine(folder), folder);
  },
});
