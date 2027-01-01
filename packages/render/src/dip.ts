/** How long the picture fades to black, and back from black, where a place or a time changes. */
export const DIP_SECONDS = 0.3;

/** A fade can never take more than half of its piece, so a very short piece still ends clear. */
const fadeSeconds = (frames: number, fps: number): number =>
  Math.min(DIP_SECONDS, frames / fps / 2);

/** The picture of a piece goes to black over its last moments. The piece keeps all its frames. */
export const fadeOutFilter = (frames: number, fps: number): string => {
  const length = fadeSeconds(frames, fps);
  return `fade=t=out:st=${(frames / fps - length).toFixed(4)}:d=${length.toFixed(4)}`;
};

/** The picture of a piece comes out of black over its first moments. The piece keeps all its frames. */
export const fadeInFilter = (frames: number, fps: number): string =>
  `fade=t=in:st=0:d=${fadeSeconds(frames, fps).toFixed(4)}`;

/** Which pieces fade out at their end, and which fade in at their start, for the given breaks. */
export const dipsOf = (
  breaksBefore: readonly boolean[],
): { fadesIn: ReadonlySet<number>; fadesOut: ReadonlySet<number> } => {
  const fadesIn = new Set<number>();
  const fadesOut = new Set<number>();
  for (const [index, isBreak] of breaksBefore.entries()) {
    if (isBreak && index > 0) {
      fadesIn.add(index);
      fadesOut.add(index - 1);
    }
  }
  return { fadesIn, fadesOut };
};
