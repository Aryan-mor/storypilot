import { z } from "zod";
import type { PictureFile } from "@packages/pictures/picture-file";
import type { PictureRequest } from "@packages/pictures/picture-request";
import { toPictureFile } from "./picture-file";
import { OPENROUTER_URL } from "./providers";

export interface PictureJob {
  references: readonly PictureFile[];
  request: PictureRequest;
}

const answerSchema = z.object({
  // eslint-disable-next-line @typescript-eslint/naming-convention -- the field name of OpenRouter
  data: z.array(z.object({ b64_json: z.string() })).min(1),
});
const errorSchema = z.object({ error: z.object({ message: z.string() }) });

const toReference = ({ bytes, mediaType }: PictureFile) => {
  const url = `data:${mediaType};base64,${Buffer.from(bytes).toString("base64")}`;
  // eslint-disable-next-line @typescript-eslint/naming-convention -- the field name of OpenRouter
  return { image_url: { url }, type: "image_url" };
};

const toBody = (modelId: string, { references, request }: PictureJob) => ({
  // eslint-disable-next-line @typescript-eslint/naming-convention -- the field name of OpenRouter
  aspect_ratio: request.shape,
  // eslint-disable-next-line @typescript-eslint/naming-convention -- the field name of OpenRouter
  input_references: references.length > 0 ? references.map(toReference) : undefined,
  model: modelId,
  prompt: request.prompt,
  resolution: request.size.toUpperCase(),
});

/** The AI SDK cannot reach the picture address of OpenRouter, so this asks it directly. */
export const makeOpenRouterPicture = async (
  secret: string,
  modelId: string,
  job: PictureJob,
  signal: AbortSignal,
): Promise<PictureFile> => {
  const response = await fetch(`${OPENROUTER_URL}/images`, {
    body: JSON.stringify(toBody(modelId, job)),
    headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" },
    method: "POST",
    // The key must not follow a redirect to another place.
    redirect: "error",
    signal,
  });
  const body: unknown = await response.json().catch(() => undefined);
  const answer = answerSchema.safeParse(body);
  const [picture] = answer.data?.data ?? [];
  if (!response.ok || !picture) {
    const reason = errorSchema.safeParse(body).data?.error.message;
    throw new Error(
      reason ?? `OpenRouter sent no picture, with status ${String(response.status)}.`,
    );
  }
  return toPictureFile(Buffer.from(picture.b64_json, "base64"));
};
