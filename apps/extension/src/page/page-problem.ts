import type { Setback } from "../tabs/page-setback";

/** Something in the page that ends the job, in words for the user. */
export class PageProblem extends Error {
  /** The site itself warned about limits or activity. */
  readonly isWarning: boolean;
  /** How the job can be tried again. Null when only the user can fix it. */
  readonly setback: Setback | null;

  constructor(
    problem: string,
    isWarning = false,
    setback: Setback | null = isWarning ? null : "stuck",
  ) {
    super(problem);
    this.isWarning = isWarning;
    this.setback = setback;
  }
}
