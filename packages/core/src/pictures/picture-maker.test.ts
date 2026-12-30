import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createChromeJobs, type ChromeJobs } from "@packages/bridge/extension-link/chrome-jobs";
import { flowProjectPathSchema } from "@packages/db/stories/google-paths";
import type { PictureFile } from "@packages/pictures/picture-file";
import type { PictureRequest } from "@packages/pictures/picture-request";
import { splitFile, toFileInfo } from "@packages/protocol/files";
import { NEW_FLOW_PROJECT } from "@packages/protocol/flow-project";
import type { JobOrder, JobReport } from "@packages/protocol/jobs";
import type { Peer } from "@packages/protocol/peer";
import { createFlowSource } from "./flow-source";
import { createPictureMaker, type PictureMaker } from "./picture-maker";

const REQUEST: PictureRequest = { prompt: "A red boat", shape: "9:16", size: "2k" };
const PICTURE: PictureFile = {
  bytes: Uint8Array.from({ length: 70_000 }, (_value, index) => index % 256),
  mediaType: "image/png",
};

let folder: string;
let chrome: ChromeJobs;
let maker: PictureMaker;
let orders: JobOrder[];
let flow: Peer<JobReport>;

const connect = (): Peer<JobReport> =>
  chrome.onConnected((order) => {
    orders.push(order);
  });

const start = (references: PictureFile[] = []): string => {
  expect(maker.start({ references, request: REQUEST })).toEqual({ ok: true });
  return orders.findLast(({ type }) => type === "pictureStart")?.id ?? "";
};

const sendPicture = (id: string): void => {
  flow.receive({ file: toFileInfo(PICTURE), id, type: "pictureFile" });
  for (const data of splitFile(PICTURE)) {
    flow.receive({ data, id, type: "filePart" });
  }
};

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "storypilot-pictures-"));
  chrome = createChromeJobs();
  const source = createFlowSource(chrome);
  maker = createPictureMaker({ folder, onChange: () => undefined, source: () => source });
  orders = [];
  flow = connect();
});

afterEach(() => rm(folder, { force: true, recursive: true }));

describe("picture maker", () => {
  it("sends the references and saves the picture that comes back", async () => {
    const id = start([PICTURE]);
    expect(orders.map(({ type }) => type)).toEqual([
      "pictureStart",
      "filePart",
      "filePart",
      "filePart",
    ]);
    flow.receive({ id, step: "waitingForPress", type: "pictureStep" });
    expect(maker.state()).toEqual({ state: "working", step: "waitingForPress" });
    sendPicture(id);
    await vi.waitFor(() => {
      expect(maker.state().state).toBe("done");
    });
    const state = maker.state();
    expect(state.state === "done" && new Uint8Array(await readFile(state.path))).toEqual(
      PICTURE.bytes,
    );
  });

  it("makes one picture at a time", () => {
    start();
    expect(maker.start({ references: [], request: REQUEST })).toMatchObject({ ok: false });
  });

  it("starts nothing after a warning until the user continues", () => {
    const id = start();
    flow.receive({ id, isWarning: true, problem: "Unusual activity", type: "pictureFailed" });
    expect(maker.start({ references: [], request: REQUEST })).toMatchObject({ ok: false });
    maker.clear();
    start();
  });

  it("gives up when the connection is lost, and starts nothing again by itself", () => {
    start();
    flow.closed();
    connect();
    expect(maker.state()).toMatchObject({ isWarning: false, state: "failed" });
    expect(orders).toHaveLength(1);
  });

  it("ignores what still comes after the user stopped", () => {
    const id = start();
    maker.stop();
    expect(orders.at(-1)).toEqual({ id, type: "pictureStop" });
    sendPicture(id);
    expect(maker.state()).toEqual({ state: "idle" });
  });

  it("passes on which Flow project to use and which one was opened", () => {
    const path = flowProjectPathSchema.parse("/project/abc-123");
    const onOpened = vi.fn();
    maker.start({
      references: [],
      request: REQUEST,
      target: { onOpened, project: NEW_FLOW_PROJECT },
    });
    const [order] = orders;
    expect(order).toMatchObject({ flowProject: NEW_FLOW_PROJECT });
    flow.receive({ id: order?.id ?? "", path, type: "flowProjectOpened" });
    expect(onOpened).toHaveBeenCalledExactlyOnceWith(path);
  });

  it("saves a picture that arrived completely before the connection was lost", async () => {
    sendPicture(start());
    flow.closed();
    await vi.waitFor(() => {
      expect(maker.state().state).toBe("done");
    });
  });

  it("gives up when the connection is lost halfway through the picture", () => {
    const id = start();
    flow.receive({ file: toFileInfo(PICTURE), id, type: "pictureFile" });
    flow.receive({ data: splitFile(PICTURE)[0] ?? "", id, type: "filePart" });
    flow.closed();
    expect(maker.state()).toMatchObject({ state: "failed" });
  });

  it("lets the next picture start as soon as one ended", async () => {
    const next = vi.fn(() => maker.start({ references: [], request: REQUEST }));
    maker.start({ onEnd: next, references: [], request: REQUEST });
    sendPicture(orders.at(-1)?.id ?? "");
    await vi.waitFor(() => {
      expect(next).toHaveReturnedWith({ ok: true });
    });
    maker.stop();
    maker.start({ onEnd: next, references: [], request: REQUEST });
    const id = orders.at(-1)?.id ?? "";
    flow.receive({ id, isWarning: false, problem: "No", type: "pictureFailed" });
    expect(next).toHaveNthReturnedWith(2, { ok: true });
  });

  it("saves nothing for the user who stopped while it was saving", async () => {
    const onSaved = vi.fn();
    const onEnd = vi.fn();
    maker.start({ onEnd, onSaved, references: [], request: REQUEST });
    const id = orders.at(-1)?.id ?? "";
    sendPicture(id);
    maker.stop();
    // The picture saved next proves that the disk had its turn.
    sendPicture(start());
    await vi.waitFor(() => {
      expect(maker.state().state).toBe("done");
    });
    expect(onSaved).not.toHaveBeenCalled();
    expect(onEnd).toHaveBeenCalledExactlyOnceWith({ state: "stopped" });
  });

  it("needs the extension", () => {
    flow.closed();
    expect(maker.start({ references: [], request: REQUEST })).toEqual({
      ok: false,
      problem: "Connect the Chrome extension first.",
    });
  });
});
