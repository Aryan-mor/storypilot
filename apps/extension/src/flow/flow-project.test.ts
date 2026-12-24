import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flowProjectPathSchema, NEW_FLOW_PROJECT } from "@packages/protocol/flow-project";
import { flowPath, forgetTestProject, saveTestProject } from "./flow-project";

const TEST_PROJECT = flowProjectPathSchema.parse("/project/test-1");
const STORY_PROJECT = flowProjectPathSchema.parse("/project/story-1");

beforeEach(() => {
  const saved = new Map<string, unknown>();
  const local = {
    get: (key: string) => Promise.resolve({ [key]: saved.get(key) }),
    remove: (key: string) => Promise.resolve(saved.delete(key)),
    set: (items: Record<string, unknown>) => {
      for (const [key, value] of Object.entries(items)) {
        saved.set(key, value);
      }
      return Promise.resolve();
    },
  };
  vi.stubGlobal("chrome", { storage: { local } });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("flowPath", () => {
  it("keeps the project for tests apart from the projects of stories", async () => {
    await saveTestProject(TEST_PROJECT);
    expect(await flowPath(undefined)).toBe("/project/test-1");
    expect(await flowPath(STORY_PROJECT)).toBe("/project/story-1");
    expect(await flowPath(NEW_FLOW_PROJECT)).toBe("/");
  });

  it("starts at the home page when no project for tests is known", async () => {
    await saveTestProject(TEST_PROJECT);
    await forgetTestProject();
    expect(await flowPath(undefined)).toBe("/");
  });
});
