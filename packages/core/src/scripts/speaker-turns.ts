import type { LineContent } from "@packages/db/scripts/query";

/** The lines in groups of the same speaker, in order. The narrator is a speaker too. */
export const speakerTurns = (lines: readonly LineContent[]): LineContent[][] => {
  const turns: LineContent[][] = [];
  for (const line of lines) {
    const turn = turns.at(-1);
    if (turn && turn[0]?.speaker === line.speaker) {
      turn.push(line);
    } else {
      turns.push([line]);
    }
  }
  return turns;
};
