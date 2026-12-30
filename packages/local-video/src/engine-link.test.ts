import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { EngineState } from "./engine";
import { createEngineLink, NO_ENGINE, type EngineSettings } from "./engine-link";
import { createStandInEngine, FREE_COMPUTER } from "./stand-in";

let root: string;
let saved: EngineSettings;
const states = new Map<string, EngineState>();

const link = createEngineLink({
  createEngine: (folder) => createStandInEngine(states.get(folder)),
  store: {
    read: () => saved,
    write: (settings) => {
      saved = settings;
    },
  },
});

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "storypilot-link-"));
  saved = NO_ENGINE;
  states.clear();
});
afterEach(() => rm(root, { force: true, recursive: true }));

describe("the link with the engine", () => {
  it("is not there until the user chooses a folder", async () => {
    expect(await link.read()).toEqual({ state: "notConnected" });
    expect(link.current()).toBeUndefined();
  });

  it("keeps the chosen folder, and the videos beside it", async () => {
    const folder = path.join(root, "Wan2GP");
    expect(await link.choose(folder)).toMatchObject({ folder, state: "ready" });
    expect(await link.read()).toEqual({
      card: FREE_COMPUTER.card?.name,
      folder,
      state: "ready",
      warnings: [],
    });
    expect(link.current()?.takesFolder).toBe(path.join(root, "storypilot-takes"));
  });

  it("does not take a folder that cannot be used, and keeps the one from before", async () => {
    const good = path.join(root, "good");
    await link.choose(good);
    const bad = path.join(root, "bad");
    states.set(bad, { problem: "This is not a folder of WanGP", state: "broken" });
    await expect(link.choose(bad)).rejects.toThrow("not a folder of WanGP");
    expect(saved.folder).toBe(good);
  });

  it("finds the videos again after another engine was chosen, or none", async () => {
    await link.choose(path.join(root, "one", "Wan2GP"));
    const takes = path.join(root, "one", "storypilot-takes");
    await mkdir(takes, { recursive: true });
    link.forget();
    expect(await link.read()).toEqual({ state: "notConnected" });
    await link.choose(path.join(root, "two", "Wan2GP"));
    expect(link.current()?.takesFolder).toBe(takes);
  });

  it("says what is wrong when the engine no longer works", async () => {
    const folder = path.join(root, "Wan2GP");
    await link.choose(folder);
    states.set(folder, { problem: "The folder is gone", state: "broken" });
    expect(await link.read()).toEqual({ folder, problem: "The folder is gone", state: "broken" });
  });
});
