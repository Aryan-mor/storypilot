/** One spoken line of a scene. */
export interface Line {
  speaker: string;
  /** How to say it, such as "calm and a little worried". */
  style?: string;
  text: string;
}

/** The most speakers that one request can speak. */
export const MAX_CONVERSATION_SPEAKERS = 2;

/**
 * Splits lines into runs that one request can speak. A run ends when the next line would bring in
 * more speakers than `maxSpeakers`.
 */
export const groupBySpeakers = <Spoken extends Line>(
  lines: readonly Spoken[],
  maxSpeakers: number,
): Spoken[][] => {
  const groups: Spoken[][] = [];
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
