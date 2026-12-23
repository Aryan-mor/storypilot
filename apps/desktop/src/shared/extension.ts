import type { ExtensionStatus } from "@packages/core/extension-link/extension-link";
import type { PairingCode } from "@packages/core/extension-link/pairing-code";

export type { ExtensionStatus } from "@packages/core/extension-link/extension-link";
export type { PairingCode } from "@packages/core/extension-link/pairing-code";

export interface ExtensionApi {
  /** Returns a function that stops listening. */
  onStatus: (onChange: (status: ExtensionStatus) => void) => () => void;
  read: () => Promise<ExtensionStatus>;
  startPairing: () => Promise<PairingCode>;
  unpair: () => Promise<void>;
}
