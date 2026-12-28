import { z } from "zod";
import type { PictureFile } from "@packages/protocol/files";
import { MAX_FILE_BYTES, MAX_REFERENCES } from "@packages/protocol/limits";
import { pictureRequestSchema, type PictureRequest } from "@packages/protocol/pictures";
import { ApiError } from "../api-error";
import { parseBody, parseValue } from "../http";
import { readPicture } from "./picture-bytes";
import { pictureSettings } from "./picture-settings";

export const IMAGE_MODEL = "flow-image";

/** One picture that is asked for. */
export interface PictureTask {
  references: readonly PictureFile[];
  request: PictureRequest;
}

const fieldsSchema = z.object({
  mask: z.unknown().optional(),
  model: z.string().nullish(),
  // In a form every value is a text.
  n: z.coerce.number().nullish(),
  prompt: pictureRequestSchema.shape.prompt,
  quality: z.string().nullish(),
  // eslint-disable-next-line @typescript-eslint/naming-convention -- the field name of OpenAI
  response_format: z.string().nullish(),
  size: z.string().nullish(),
  stream: z.union([z.boolean(), z.stringbool()]).nullish(),
});
type Fields = z.output<typeof fieldsSchema>;

const editSchema = fieldsSchema.extend({
  images: z
    .array(
      // eslint-disable-next-line @typescript-eslint/naming-convention -- the field names of OpenAI
      z.object({ file_id: z.string().nullish(), image_url: z.string().nullish() }),
    )
    .nullish(),
});

const refuse = (problem: string): never => {
  throw new ApiError("unsupported_parameter", problem);
};

/** Refuses what would give a wrong result if it was ignored. */
const toRequest = ({ mask, model, n, prompt, quality, ...fields }: Fields): PictureRequest => {
  if ((model ?? IMAGE_MODEL) !== IMAGE_MODEL) {
    throw new ApiError("model_not_found", `The only picture model is ${IMAGE_MODEL}.`);
  }
  if ((n ?? 1) > 1) {
    return refuse("Only one picture can be asked for.");
  }
  if (mask !== undefined && mask !== null) {
    return refuse("Flow cannot change only a part of a picture, so a mask cannot be used.");
  }
  if (fields.stream) {
    return refuse("A picture cannot be streamed.");
  }
  if (fields.response_format === "url") {
    return refuse("There is no address for a picture. It comes as b64_json.");
  }
  return { prompt, ...pictureSettings(fields.size, quality) };
};

const toReference = (bytes: Uint8Array<ArrayBuffer>): PictureFile => {
  const facts = readPicture(bytes);
  if (!facts || bytes.length > MAX_FILE_BYTES) {
    const limit = MAX_FILE_BYTES / 1024 / 1024;
    throw new ApiError(
      "invalid_request",
      `Each picture must be PNG, JPEG or WebP up to ${limit} MB.`,
    );
  }
  return { bytes, mediaType: facts.mediaType };
};

/** Nothing is fetched for a caller, so only the picture itself is taken. */
const fromDataUrl = (url: string | null | undefined): Uint8Array<ArrayBuffer> => {
  const start = url?.startsWith("data:") ? url.indexOf(";base64,") : -1;
  if (start < 0) {
    return refuse("Send each picture as a data: address with base64, not as a file id or a link.");
  }
  return Buffer.from((url ?? "").slice(start + ";base64,".length), "base64");
};

const toEditTask = (fields: Fields, pictures: readonly Uint8Array<ArrayBuffer>[]): PictureTask => {
  const request = toRequest(fields);
  if (pictures.length === 0 || pictures.length > MAX_REFERENCES) {
    const problem = `Give one to ${MAX_REFERENCES} pictures.`;
    throw new ApiError("invalid_request", problem);
  }
  return { references: pictures.map(toReference), request };
};

/** `POST /v1/images/generations` */
export const readGeneration = (body: string): PictureTask => ({
  references: [],
  request: toRequest(parseBody(body, fieldsSchema)),
});

const readForm = async (body: Buffer, contentType: string): Promise<FormData> => {
  try {
    const form = new Response(new Uint8Array(body), { headers: { "content-type": contentType } });
    return await form.formData();
  } catch {
    throw new ApiError("invalid_request", "The form cannot be read.");
  }
};

const readFormEdit = async (body: Buffer, contentType: string): Promise<PictureTask> => {
  const form = await readForm(body, contentType);
  const files = [...form.getAll("image"), ...form.getAll("image[]")];
  const pictures = await Promise.all(
    files.map(async (file) =>
      typeof file === "string"
        ? refuse("Send each picture as a file.")
        : new Uint8Array(await file.arrayBuffer()),
    ),
  );
  const texts = Object.fromEntries([...form].filter(([, value]) => typeof value === "string"));
  const mask = form.has("mask") ? true : undefined;
  return toEditTask(parseValue({ ...texts, mask }, fieldsSchema), pictures);
};

/** `POST /v1/images/edits`, as a form with files or as JSON with data: addresses. */
export const readEdit = async (body: Buffer, contentType: string): Promise<PictureTask> => {
  if (contentType.startsWith("multipart/form-data")) {
    return readFormEdit(body, contentType);
  }
  const { images, ...fields } = parseBody(body.toString("utf8"), editSchema);
  const pictures = (images ?? []).map((image) => fromDataUrl(image.image_url));
  return toEditTask(fields, pictures);
};
