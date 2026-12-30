import { generateImage } from "ai";
import type { PictureFile } from "@packages/pictures/picture-file";
import type { PictureShape, PictureSize } from "@packages/pictures/picture-options";
import { makeProgramPicture } from "./command-work";
import { makeOpenRouterPicture, type PictureJob } from "./openrouter-picture";
import { toPictureFile } from "./picture-file";
import { createGoogleProvider, createOpenAiProvider, createVertexProvider } from "./providers";
import type { ApiService, Performer } from "./settings";

const TIMEOUT_MS = 10 * 60 * 1000;

type ModelOptions = Pick<
  Parameters<typeof generateImage>[0],
  "aspectRatio" | "model" | "providerOptions" | "size"
>;

const PIXELS = {
  "1k": { "1:1": "1024x1024", "9:16": "720x1280", "16:9": "1280x720" },
  "2k": { "1:1": "2048x2048", "9:16": "1152x2048", "16:9": "2048x1152" },
} as const satisfies Record<PictureSize, Record<PictureShape, `${number}x${number}`>>;

/** Gemini takes a shape and a rough size, OpenAI-style services take pixels. */
const modelOptions = (
  service: Exclude<ApiService, { type: "openrouter" }>,
  modelId: string,
  { shape, size }: PictureJob["request"],
): ModelOptions => {
  const imageConfig = { imageSize: size.toUpperCase() };
  switch (service.type) {
    case "google": {
      return {
        aspectRatio: shape,
        model: createGoogleProvider(service.secret).image(modelId),
        providerOptions: { google: { imageConfig } },
      };
    }
    case "vertex": {
      return {
        aspectRatio: shape,
        model: createVertexProvider(service.secret).image(modelId),
        providerOptions: { googleVertex: { imageConfig } },
      };
    }
    case "custom": {
      return {
        model: createOpenAiProvider(service.secret, service.baseUrl).image(modelId),
        size: PIXELS[size][shape],
      };
    }
    case "openai": {
      return {
        model: createOpenAiProvider(service.secret).image(modelId),
        size: PIXELS[size][shape],
      };
    }
  }
};

/** Has a service or plugin make one picture. It asks once, because each try can cost money. */
export const makePicture = async (
  service: Performer,
  modelId: string,
  job: PictureJob,
  signal: AbortSignal,
): Promise<PictureFile> => {
  if (service.type === "command" || service.type === "plugin") {
    return makeProgramPicture(service, job, signal);
  }
  const abortSignal = AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]);
  if (service.type === "openrouter") {
    return makeOpenRouterPicture(service.secret, modelId, job, abortSignal);
  }
  const { references, request } = job;
  const { prompt } = request;
  const { image } = await generateImage({
    ...modelOptions(service, modelId, request),
    abortSignal,
    maxRetries: 0,
    n: 1,
    prompt:
      references.length > 0
        ? { images: references.map(({ bytes }) => bytes), text: prompt }
        : prompt,
  });
  return toPictureFile(image.uint8Array);
};
