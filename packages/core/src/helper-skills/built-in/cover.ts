import { defineBuiltIn } from "./define-built-in";

export const COVER_SKILL = defineBuiltIn({
  body: `- Format 9:16, 1080x1920. Keep everything that matters in the centred 1080x1080 square, because feeds and grids crop the rest.
- One focal face with a strong emotion (shock, fear, anger, heartbreak), large and in sharp focus. No crowds and no collage.
- A headline of 3 to 6 words in the language of the cover, with the hook of the episode and no spoilers of the ending.
- The position, font and colour of the headline are the same on every cover of the series. The template of the app fixes them.
- A small badge "Ep N" in the same corner on every cover.
- Write the image prompt without any text in it: the headline and the badge are added over the picture.
- Save the plan of a cover with covers_save: one image prompt, a headline for each language of the story, and the badge.`,
  category: "cover",
  description: "Use when you plan the cover of an episode: its picture, headline and badge.",
  name: "Cover: one face, short headline, safe zone",
  slug: "cover-face-headline-safe-zone",
});
