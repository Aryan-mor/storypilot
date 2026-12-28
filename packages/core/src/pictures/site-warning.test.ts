import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createChromeJobs } from "@packages/bridge/extension-link/chrome-jobs";
import type { JobOrder } from "@packages/protocol/jobs";
import { createFlowSource } from "./flow-source";
import { createPictureMaker } from "./picture-maker";

let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "storypilot-warning-"));
});

afterEach(() => rm(folder, { force: true, recursive: true }));

const setUp = (warning?: string) => {
  const chrome = createChromeJobs();
  const source = createFlowSource(chrome);
  const onWarningSeen = vi.fn();
  const maker = createPictureMaker({
    folder,
    onChange: () => undefined,
    onWarningSeen,
    source: () => source,
    warning,
  });
  const orders: JobOrder[] = [];
  const flow = chrome.onConnected((order) => {
    orders.push(order);
  });
  return { flow, maker, onWarningSeen, orders };
};

const fail = (isWarning: boolean) => {
  const { flow, maker, onWarningSeen, orders } = setUp();
  maker.start({ references: [], request: { prompt: "A boat", shape: "9:16", size: "2k" } });
  const id = orders.at(-1)?.id ?? "";
  flow.receive({ id, isWarning, problem: "No picture", type: "pictureFailed" });
  maker.clear();
  return onWarningSeen;
};

describe("the warning of a site", () => {
  it("is lifted when the user continues after it", () => {
    expect(fail(true)).toHaveBeenCalledOnce();
  });

  it("is not touched when another failure is dismissed", () => {
    expect(fail(false)).not.toHaveBeenCalled();
  });

  it("that was saved is lifted the same way", () => {
    const { maker, onWarningSeen } = setUp("Unusual activity");
    maker.clear();
    expect(onWarningSeen).toHaveBeenCalledOnce();
  });
});
