import type { RefusalReason } from "./messages";

/** Ends a handshake with a reason that the user can be told. */
export class Refusal extends Error {
  readonly reason: RefusalReason;

  constructor(reason: RefusalReason) {
    super(reason);
    this.reason = reason;
  }
}
