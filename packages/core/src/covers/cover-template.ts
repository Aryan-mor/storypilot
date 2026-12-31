/**
 * The template of every cover of a series, from the cover skill. It is the same for all episodes,
 * so the position, font and colour of the headline never change from one cover to the next.
 */
export const COVER_TEMPLATE = {
  badge: {
    maxLength: 12,
    placement: "top-left corner of the safe zone",
    size: "small",
  },
  canvas: { height: 1920, width: 1080 },
  headline: {
    colour: "white with a dark outline",
    font: "bold sans-serif, the same on every cover",
    maxWords: 6,
    minWords: 3,
    placement: "lower part of the safe zone, centred",
  },
  image: {
    focus: "one face with a strong emotion, large and sharp",
    text: "none: the headline and the badge are added over the picture",
  },
  /** Everything that matters stays in this centred square, because feeds crop the rest. */
  safeZone: { height: 1080, width: 1080, x: 0, y: 420 },
} as const;
