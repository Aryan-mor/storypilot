/** Something in the page that ends the job, in words for the user. */
export class PageProblem extends Error {
  /** The site itself warned about limits or activity. */
  readonly isWarning: boolean;

  constructor(problem: string, isWarning = false) {
    super(problem);
    this.isWarning = isWarning;
  }
}
