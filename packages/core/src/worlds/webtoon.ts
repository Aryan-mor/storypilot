import { DRAWN_PEOPLE, drawnWorld } from "./drawn-world";

export const WEBTOON_LOOK = {
  background: "Softly blurred detailed background.",
  face: "Large luminous detailed eyes with thick dark lashes, bold dark brows, a small straight nose, full softly shaded lips, a rosy blush on cheeks and nose, glossy hair strands with painted highlights. An adult face.",
  style:
    "Richly painted semi-realistic 2D webtoon illustration, like a premium romance webtoon cover: fine dark line art, deep painterly shading with soft strong shadows and glowing highlights, rich colours, high contrast.",
} as const;

/** The same art without the words about romance and grown-up faces. */
export const WEBTOON_PLAIN_LOOK = {
  background: WEBTOON_LOOK.background,
  face: "Large bright eyes, simple soft features, glossy hair strands with painted highlights.",
  style:
    "Richly painted semi-realistic 2D webtoon illustration, like a warm family story: fine dark line art, deep painterly shading with soft shadows and glowing highlights, rich colours.",
} as const;

export const WEBTOON = drawnWorld({
  ...WEBTOON_LOOK,
  others: WEBTOON_PLAIN_LOOK,
  kinds: DRAWN_PEOPLE,
  name: "Animation: Semi-realistic Webtoon",
  pictureWord: "webtoon-style",
});
