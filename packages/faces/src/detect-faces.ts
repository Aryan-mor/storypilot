import * as runtime from "@tensorflow/tfjs";
import { setThreadsCount, setWasmPaths } from "@tensorflow/tfjs-backend-wasm";
import * as faceapi from "@vladmandic/face-api/dist/face-api.node-wasm.js";
import path from "node:path";
import type { DetectFaces, FoundFace, Pixels } from "./face";

export interface DetectorFiles {
  /** Holds the weights that come with face-api. */
  modelDir: string;
  /** Holds the wasm files of TensorFlow. */
  wasmDir: string;
}

const MIN_CONFIDENCE = 0.3;

/** The tensors of the TensorFlow that face-api uses, whose types are its own. */
const { tf } = faceapi;

const load = async ({ modelDir, wasmDir }: DetectorFiles): Promise<void> => {
  // One thread, because the threaded build starts workers from files that a packed app has not.
  setThreadsCount(1);
  setWasmPaths(`${wasmDir}${path.sep}`);
  await runtime.setBackend("wasm");
  await runtime.ready();
  await faceapi.nets.ssdMobilenetv1.loadFromDisk(modelDir);
  await faceapi.nets.faceLandmark68Net.loadFromDisk(modelDir);
  await faceapi.nets.faceRecognitionNet.loadFromDisk(modelDir);
};

const detect = async ({ data, height, width }: Pixels): Promise<FoundFace[]> => {
  const image = tf.tensor3d(new Int32Array(data), [height, width, 3], "int32");
  try {
    const found = await faceapi
      .detectAllFaces(image, new faceapi.SsdMobilenetv1Options({ minConfidence: MIN_CONFIDENCE }))
      .withFaceLandmarks()
      .withFaceDescriptors();
    return found.map(({ descriptor, detection: { box } }) => ({
      box: {
        height: box.height / height,
        width: box.width / width,
        x: box.x / width,
        y: box.y / height,
      },
      descriptor,
    }));
  } finally {
    image.dispose();
  }
};

/** Finds faces on this computer. Loads the models the first time, and nothing leaves the machine. */
export const createDetector = (files: DetectorFiles): DetectFaces => {
  let ready: Promise<void> | undefined;
  return async (pixels) => {
    ready ??= load(files);
    await ready;
    return detect(pixels);
  };
};
