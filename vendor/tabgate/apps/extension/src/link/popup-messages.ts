import { z } from "zod";
import { pairingCodeSchema } from "@packages/protocol/messages";

/** What the popup asks the background worker to do. */
export const popupMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("connect") }),
  z.object({ code: pairingCodeSchema, type: z.literal("pair") }),
]);
export type PopupMessage = z.infer<typeof popupMessageSchema>;
