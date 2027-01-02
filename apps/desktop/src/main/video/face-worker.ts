import { parentPort, workerData } from "node:worker_threads";
import { createDetector } from "@packages/faces/detect-faces";
import { detectorFilesSchema, faceRequestSchema, type FaceReply } from "./face-messages";

// Runs off the main thread, because looking at one picture takes about a second of one core.
const detect = createDetector(detectorFilesSchema.parse(workerData));

parentPort?.on("message", (message: unknown) => {
  const { id, pixels } = faceRequestSchema.parse(message);
  const reply = (answer: FaceReply): void => {
    parentPort?.postMessage(answer);
  };
  detect(pixels).then(
    (faces) => {
      reply({ faces, id });
    },
    (cause: unknown) => {
      reply({ error: cause instanceof Error ? cause.message : String(cause), id });
    },
  );
});
