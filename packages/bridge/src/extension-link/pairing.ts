import { z } from "zod";
import { hex32Schema } from "@packages/protocol/messages";

const EXTENSION_ORIGIN = /^chrome-extension:\/\/[a-p]{32}$/;

/** Any website can open a socket to this computer, but only an extension has this origin. */
export const extensionOriginSchema = z.string().regex(EXTENSION_ORIGIN);

/** The one extension that may connect, and the secret both sides keep. */
export const pairingSchema = z.object({ origin: extensionOriginSchema, secret: hex32Schema });
export type Pairing = z.infer<typeof pairingSchema>;

/** Must keep the secret encrypted. */
export interface PairingStore {
  read: () => Promise<Pairing | undefined>;
  remove: () => Promise<void>;
  write: (pairing: Pairing) => Promise<void>;
}
