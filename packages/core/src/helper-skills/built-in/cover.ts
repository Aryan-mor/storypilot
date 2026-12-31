import { defineBuiltIn } from "./define-built-in";

export const COVER_SKILL = defineBuiltIn({
  body: `- Canvas: 9:16 (1080x1920). Keep every key element (face, headline, badge) inside the centred 1080x1080 safe zone (y 420-1500), because feeds and grids crop the rest.
- Composition: one focal face, large, sharp, eyes open and readable (eyes around y 700-780), with one strong emotion (shock, hurt, fury, fake tears, smug smile). High contrast: lit face against a darker or blurred background; rival or situation may appear behind in soft focus.
- Headline: 3-6 words in English and the same idea in natural spoken Persian (colloquial, never literal). Tease the episode's hook (first 15 s conflict) without repeating the caption, metadata hook line, or first spoken line.
- Series style (identical on every episode): headline centred in the lower safe zone (y 1180-1460); EN in Anton all caps, white, ~110 px with one key word in cherry red #E0182D; FA in Vazirmatn Black, white, ~92 px, RTL directly under EN; 70% black drop shadow over a soft black gradient.
- Badge: top-left of the safe zone (x 120, y 440), cherry-red #E0182D rounded rectangle (190x80 px), white Anton 56 px text "Ep N".
- Generate the image with no text; headline and badge are added over the picture. Adults only; women do not wear hijab unless the story says so.
- Image prompt template: "Vertical 9:16 cinematic photo, [place and light]. Close-up of an adult [woman/man], [age], [exact locked face and hair], [eyes wide open + emotion], [locked outfit for that story day]. Behind them, soft focus: [rival or conflict]. High contrast, [light source] on the face, face centred, no text, no hijab."
- Save the cover plan with covers_save: one image prompt, a headline for each language of the story, and the badge.`,
  category: "cover",
  description: "Use when you plan the cover of an episode: its picture, headline and badge.",
  name: "Cover: one face, short headline, safe zone",
  slug: "cover-face-headline-safe-zone",
});
