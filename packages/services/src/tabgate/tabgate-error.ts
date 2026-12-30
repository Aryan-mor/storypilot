/** A failure of a call to tabgate. The code is tabgate's, or one of the client's own. */
export class TabgateError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "TabgateError";
    this.code = code;
  }

  /** Google warned, so nothing starts there until the person looked. */
  get isWarning(): boolean {
    return this.code === "site_warning";
  }
}

export const hasCode = (error: unknown, code: string): boolean =>
  error instanceof TabgateError && error.code === code;
