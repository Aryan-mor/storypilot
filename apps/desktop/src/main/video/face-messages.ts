import { z } from "zod";
import type { FoundFace } from "@packages/faces/face";

export const detectorFilesSchema = z.object({ modelDir: z.string(), wasmDir: z.string() });

export const faceRequestSchema = z.object({
  id: z.number(),
  pixels: z.object({ data: z.instanceof(Uint8Array), height: z.number(), width: z.number() }),
});

const faceSchema = z.object({
  box: z.object({ height: z.number(), width: z.number(), x: z.number(), y: z.number() }),
  descriptor: z.instanceof(Float32Array),
});

export const faceReplySchema = z.union([
  z.object({ faces: z.array(faceSchema), id: z.number() }),
  z.object({ error: z.string(), id: z.number() }),
]);

/** What the worker sends, which the main process reads with the schema above. */
export type FaceReply = { error: string; id: number } | { faces: readonly FoundFace[]; id: number };
