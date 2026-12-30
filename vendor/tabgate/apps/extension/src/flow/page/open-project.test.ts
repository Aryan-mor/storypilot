import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PAUSE_MS } from "../../page/dom";
import { openProject } from "./open-project";
import { SELECTORS } from "./selectors";

/** Longer than the pauses of one run, shorter than a wait that gives up. */
const RUN_MS = 10_000;
/** Longer than every wait of one run together. */
const GIVE_UP_MS = 100_000;

const HOME_TABS = ["Quick Flows", "Projects"] as const;

interface PageState {
  hasNewProject: boolean;
  hasTabs: boolean;
  path: string;
  selected: (typeof HOME_TABS)[number];
}

/** Only what `openProject` reads and clicks. A project whose path ends in `gone` was deleted. */
const fakeFlow = (start: Partial<PageState> = {}) => {
  const state: PageState = {
    hasNewProject: true,
    hasTabs: true,
    path: "/",
    selected: "Projects",
    ...start,
  };
  const clicks: string[] = [];

  const element = (text: string, onClick: () => void, selected?: boolean) => ({
    click: () => {
      clicks.push(text);
      onClick();
    },
    getAttribute: (name: string) =>
      name === "aria-selected" && selected !== undefined ? String(selected) : null,
    textContent: text,
  });

  const isHome = (): boolean => !state.path.includes("/project/");
  const isGone = (): boolean => state.path.endsWith("gone");

  const tabs = () =>
    HOME_TABS.map((name) =>
      element(
        name,
        () => {
          state.selected = name;
        },
        state.selected === name,
      ),
    );

  const newProject = () =>
    element("New project", () => {
      state.path = "/u/4/project/new-1";
    });

  const wayBack = () =>
    element("Back to projects", () => {
      state.path = "/u/4/";
    });

  const listed: Record<string, () => unknown[]> = {
    a: () => (isGone() ? [wayBack()] : []),
    button: () => {
      const isShown = !state.hasTabs || state.selected === "Projects";
      return isHome() && isShown && state.hasNewProject ? [newProject()] : [];
    },
    [SELECTORS.tab]: () => (isHome() && state.hasTabs ? tabs() : []),
  };
  const composer: string[] = [SELECTORS.promptBox, SELECTORS.settings];

  vi.stubGlobal("location", {
    get pathname() {
      return state.path;
    },
  });
  vi.stubGlobal("document", {
    querySelector: (selector: string) =>
      composer.includes(selector) && !isHome() && !isGone() ? {} : null,
    querySelectorAll: (selector: string) => listed[selector]?.() ?? [],
  });

  return { clicks };
};

const run = async (signal = new AbortController().signal) => {
  const opened = openProject(signal);
  await vi.advanceTimersByTimeAsync(RUN_MS);
  return opened;
};

describe("openProject", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("selects Projects first when Quick Flows is selected", async () => {
    const { clicks } = fakeFlow({ path: "/u/4/", selected: "Quick Flows" });
    await expect(run()).resolves.toBe("/project/new-1");
    expect(clicks).toEqual(["Projects", "New project"]);
  });

  it("leaves the tabs alone when Projects is selected", async () => {
    const { clicks } = fakeFlow();
    await expect(run()).resolves.toBe("/project/new-1");
    expect(clicks).toEqual(["New project"]);
  });

  it("makes a project on a home page without tabs", async () => {
    const { clicks } = fakeFlow({ hasTabs: false });
    await expect(run()).resolves.toBe("/project/new-1");
    expect(clicks).toEqual(["New project"]);
  });

  it("stays in a project that is already open", async () => {
    const { clicks } = fakeFlow({ path: "/u/4/project/abc" });
    await expect(run()).resolves.toBe("/project/abc");
    expect(clicks).toEqual([]);
  });

  it("selects Projects after going back from a deleted project", async () => {
    const { clicks } = fakeFlow({ path: "/u/4/project/gone", selected: "Quick Flows" });
    await expect(run()).resolves.toBe("/project/new-1");
    expect(clicks).toEqual(["Back to projects", "Projects", "New project"]);
  });

  it("clicks no tab when the user stops during the pause before it", async () => {
    const { clicks } = fakeFlow({ selected: "Quick Flows" });
    const stopping = new AbortController();
    const result = expect(openProject(stopping.signal)).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(PAUSE_MS.min / 2);
    stopping.abort();
    await vi.advanceTimersByTimeAsync(PAUSE_MS.max);
    await result;
    expect(clicks).toEqual([]);
  });

  it("says what is missing when Projects has no New project button either", async () => {
    const { clicks } = fakeFlow({ hasNewProject: false, selected: "Quick Flows" });
    const result = expect(openProject(new AbortController().signal)).rejects.toThrow(
      "the New project button",
    );
    await vi.advanceTimersByTimeAsync(GIVE_UP_MS);
    await result;
    expect(clicks).toEqual(["Projects"]);
  });
});
