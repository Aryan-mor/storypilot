/** One spoken line of a scene. */
export interface Line {
  speaker: string;
  /** How to say it, such as "calm and a little worried". */
  style?: string;
  text: string;
}

/**
 * Splits lines into runs that one request can speak. A run ends when the next line would bring in
 * more speakers than `maxSpeakers`.
 */
export const groupBySpeakers = (lines: readonly Line[], maxSpeakers: number): Line[][] => {
  const groups: Line[][] = [];
  for (const line of lines) {
    const current = groups.at(-1);
    const speakers = new Set([...(current ?? []), line].map(({ speaker }) => speaker));
    if (current && speakers.size <= maxSpeakers) {
      current.push(line);
    } else {
      groups.push([line]);
    }
  }
  return groups;
};
