interface DetailsProps {
  /** Those without a text are left out. */
  entries: readonly (readonly [label: string, text: string])[];
}

/** Saved words with their names, in full. */
export const Details = ({ entries }: DetailsProps) => (
  <dl className="space-y-2">
    {entries
      .filter(([, text]) => text !== "")
      .map(([label, text]) => (
        <div key={label}>
          <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
          <dd className="text-left text-sm text-pretty wrap-anywhere" dir="auto">
            {text}
          </dd>
        </div>
      ))}
  </dl>
);
