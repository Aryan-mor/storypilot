import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { flowProjectPathSchema } from "@packages/protocol/flow-project";
import { createFlowProjectFile, rememberFlowProject } from "./flow-project";

const project = flowProjectPathSchema.parse("/project/api");

let folder: string;

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "flow-project-"));
});

afterEach(() => {
  rmSync(folder, { force: true, recursive: true });
});

describe("the Flow project of the API", () => {
  const file = (): string => path.join(folder, "flow-project.json");

  it("is still there after a restart", () => {
    rememberFlowProject(createFlowProjectFile(file())).write(project);
    expect(rememberFlowProject(createFlowProjectFile(file())).read()).toBe(project);
  });

  it("is none without a file that can be read", () => {
    expect(createFlowProjectFile(file()).read()).toBeUndefined();
    writeFileSync(file(), "not json");
    expect(createFlowProjectFile(file()).read()).toBeUndefined();
  });

  it("is remembered when it cannot be saved", () => {
    const remembered = rememberFlowProject({
      read: () => undefined,
      write: () => {
        throw new Error("Disk full");
      },
    });
    remembered.write(project);
    expect(remembered.read()).toBe(project);
  });
});
