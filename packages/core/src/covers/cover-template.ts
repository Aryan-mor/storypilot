/**
 * The template of every cover of a series, from the cover skill. It is the same for all episodes,
 * so the position, font and colour of the headline never change from one cover to the next.
 */
export const COVER_TEMPLATE = {
  badge: {
    colour: "white text on cherry-red #E0182D rounded rectangle",
    font: "Anton 56 px",
    maxLength: 12,
    placement: "top-left corner of the safe zone (x 120, y 440)",
    size: "190x80 px",
  },
  canvas: { height: 1920, width: 1080 },
  headline: {
    accentColour: "#E0182D",
    colour: "white with 70% black drop shadow over a soft black gradient",
    font: "EN: Anton all caps ~110 px; FA: Vazirmatn Black ~92 px RTL under EN",
    maxWords: 6,
    minWords: 3,
    placement: "lower part of the safe zone, centred (y 1180-1460)",
  },
  image: {
    focus: "one adult focal face, eyes open (y 700-780), strong emotion, high contrast",
    text: "none: the headline and the badge are added over the picture",
  },
  /** Everything that matters stays in this centred square, because feeds crop the rest. */
  safeZone: { height: 1080, width: 1080, x: 0, y: 420 },
} as const;
