import { Worker } from "node:worker_threads";
import type { DetectorFiles } from "@packages/faces/detect-faces";
import workerFile from "./face-worker?modulePath";

export const startFaceWorker = (files: DetectorFiles): Worker =>
  new Worker(workerFile, { workerData: files });
