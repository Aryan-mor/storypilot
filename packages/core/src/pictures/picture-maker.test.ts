import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { splitFile, toFileInfo, type PictureFile } from "@packages/protocol/files";
import { flowProjectPathSchema, NEW_FLOW_PROJECT } from "@packages/protocol/flow-project";
import type { JobOrder, JobReport } from "@packages/protocol/jobs";
import type { Peer } from "@packages/protocol/peer";
import type { PictureRequest } from "@packages/protocol/pictures";
import { createChromeJobs, type ChromeJobs } from "../extension-link/chrome-jobs";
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
  maker = createPictureMaker({ chrome, folder, onChange: () => undefined });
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

  it("needs the extension", () => {
    flow.closed();
    expect(maker.start({ references: [], request: REQUEST })).toEqual({
      ok: false,
      problem: "Connect the Chrome extension first.",
    });
  });
});
