import { defineBuiltIn } from "./define-built-in";

export const GOOGLE_FLOW_SKILL = defineBuiltIn({
  body: `- Google Flow refuses pictures of people under 18, also the ones that were generated. A refused shot needs another picture service.
- The app never sends the reference picture of a minor to Flow. It describes them in words and frames them from behind, far away or turned, so their face is not the focus.
- Set the age of every character (characters_setAge) before pictures are drawn.
- When a script has a child in a shot, write the shot so that it works without the face: a back, a hand, a long view.
- A shot that Flow refused is marked and skipped while Flow draws. Choose another picture service under Connections to draw it.`,
  category: "image-provider",
  description: "Use when a script has a child in a shot, or when Google Flow refuses a picture.",
  name: "Google Flow and minors",
  slug: "google-flow-minors",
});
