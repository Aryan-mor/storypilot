import { expect, vi } from "vitest";
import { createChromeJobs } from "@packages/bridge/extension-link/chrome-jobs";
import { createWarningLock } from "@packages/bridge/warnings/warning-lock";
import type { PictureFile } from "@packages/pictures/picture-file";
import { splitFile, toFileInfo } from "@packages/protocol/files";
import type { JobOrder, JobReport } from "@packages/protocol/jobs";
import type { Peer } from "@packages/protocol/peer";
import { createFlowSource } from "./flow-source";
import { createPictureMaker, type PictureMaker } from "./picture-maker";

export const PICTURE: PictureFile = { bytes: Uint8Array.from([1, 2, 3]), mediaType: "image/jpeg" };

/** Saving a file can take long while the other packages run their tests too. */
export const PATIENCE = { timeout: 5000 };

export interface FakeFlow {
  /** What the app asked for, oldest first. */
  orders: JobOrder[];
  peer: Peer<JobReport>;
  pictures: PictureMaker;
}

/** For tests: the picture maker with an extension that only writes down what it is asked. */
export const createFakeFlow = (folder: string, warning?: string): FakeFlow => {
  const warnings = createWarningLock();
  if (warning !== undefined) {
    warnings.lock("flow", warning);
  }
  const chrome = createChromeJobs(undefined, warnings);
  const orders: JobOrder[] = [];
  const source = createFlowSource(chrome);
  const pictures = createPictureMaker({
    folder,
    onChange: () => undefined,
    source: () => source,
    onWarningSeen: () => {
      warnings.unlock("flow");
    },
    warning,
  });
  const peer = chrome.onConnected((order) => {
    orders.push(order);
  });
  return { orders, peer, pictures };
};

export const startsOf = ({ orders }: FakeFlow) =>
  orders.filter((order) => order.type === "pictureStart");

/** Sends the finished picture back and waits until it is saved. */
export const deliver = async (flow: FakeFlow): Promise<void> => {
  const count = startsOf(flow).length;
  const id = startsOf(flow).at(-1)?.id ?? "";
  flow.peer.receive({ file: toFileInfo(PICTURE), id, type: "pictureFile" });
  for (const data of splitFile(PICTURE)) {
    flow.peer.receive({ data, id, type: "filePart" });
  }
  await vi.waitFor(() => {
    // A queue can start the next picture at once, which also means that this one is saved.
    const isSaving = flow.pictures.state().state === "working" && startsOf(flow).length === count;
    expect(isSaving).toBe(false);
  }, PATIENCE);
};
