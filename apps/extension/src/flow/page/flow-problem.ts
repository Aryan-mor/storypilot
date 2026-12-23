/** Something in Flow that ends the picture, in words for the user. */
export class FlowProblem extends Error {
  /** Flow itself warned about limits or activity. */
  readonly isWarning: boolean;

  constructor(problem: string, isWarning = false) {
    super(problem);
    this.isWarning = isWarning;
  }
}

export const missing = (what: string): FlowProblem =>
  new FlowProblem(
    `StoryPilot could not find ${what} in Flow. Flow must be in English, or its page changed.`,
  );
