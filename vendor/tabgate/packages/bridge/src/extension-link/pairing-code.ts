import { randomInt } from "node:crypto";
import { PAIRING_CODE_LENGTH } from "@packages/protocol/limits";
import type { RefusalReason } from "@packages/protocol/messages";

const LIFETIME_MS = 5 * 60 * 1000;
const MAX_WRONG_TRIES = 5;

export interface PairingCode {
  code: string;
  expiresAt: number;
}

interface PairingCodes {
  cancel: () => void;
  /** Starts a new code. The one before it stops working. */
  issue: () => PairingCode;
  /** Uses up the code. Undefined when it was right. */
  redeem: (code: string) => RefusalReason | undefined;
}

export const createPairingCodes = (): PairingCodes => {
  let current: undefined | (PairingCode & { wrongTries: number });

  const cancel = (): void => {
    current = undefined;
  };

  return {
    cancel,
    issue: () => {
      const code = String(randomInt(10 ** PAIRING_CODE_LENGTH)).padStart(PAIRING_CODE_LENGTH, "0");
      const expiresAt = Date.now() + LIFETIME_MS;
      current = { code, expiresAt, wrongTries: 0 };
      return { code, expiresAt };
    },
    redeem: (code) => {
      if (!current || current.expiresAt <= Date.now()) {
        cancel();
        return "codeExpired";
      }
      if (current.code === code) {
        cancel();
        return undefined;
      }
      current.wrongTries += 1;
      if (current.wrongTries >= MAX_WRONG_TRIES) {
        cancel();
      }
      return "codeWrong";
    },
  };
};
