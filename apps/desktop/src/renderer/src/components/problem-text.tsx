interface ProblemTextProps {
  /** Nothing is shown for an empty text. */
  problem: string;
}

export const ProblemText = ({ problem }: ProblemTextProps) =>
  problem ? (
    <p className="text-sm break-words text-destructive" role="alert">
      {problem}
    </p>
  ) : null;
