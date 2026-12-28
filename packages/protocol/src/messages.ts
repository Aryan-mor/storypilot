import { z } from "zod";
import { chatOrderSchema, chatReportSchema } from "./chat";
import { PAIRING_CODE_LENGTH } from "./limits";
import { pictureOrderSchema, pictureReportSchema } from "./pictures";

/** 32 random bytes, or a SHA-256 signature, as hex. */
const HEX_32_BYTES = /^[0-9a-f]{64}$/;
export const hex32Schema = z.string().regex(HEX_32_BYTES);

export const pairingCodeSchema = z.string().regex(new RegExp(`^\\d{${PAIRING_CODE_LENGTH}}$`));

export const REFUSALS = ["codeExpired", "codeWrong", "notPaired", "notSaved"] as const;
export type RefusalReason = (typeof REFUSALS)[number];

export const extensionMessageSchema = z.discriminatedUnion("type", [
  z.object({ code: pairingCodeSchema, type: z.literal("pair") }),
  z.object({ nonce: hex32Schema, type: z.literal("connect") }),
  z.object({ proof: hex32Schema, type: z.literal("prove") }),
  z.object({ type: z.literal("alive") }),
  chatReportSchema,
  pictureReportSchema,
]);
export type ExtensionMessage = z.infer<typeof extensionMessageSchema>;

export const appMessageSchema = z.discriminatedUnion("type", [
  z.object({ secret: hex32Schema, type: z.literal("paired") }),
  z.object({ nonce: hex32Schema, proof: hex32Schema, type: z.literal("challenge") }),
  z.object({ type: z.literal("ready") }),
  z.object({ reason: z.enum(REFUSALS), type: z.literal("refused") }),
  z.object({ type: z.literal("unpaired") }),
  chatOrderSchema,
  pictureOrderSchema,
]);
export type AppMessage = z.infer<typeof appMessageSchema>;
