import { defineBuiltIn } from "./define-built-in";

export const GOOGLE_FLOW_SKILL = defineBuiltIn({
  body: `- Google Flow refuses pictures of minors.
- The Flow plugin (tabgate) handles this; StoryPilot has no built-in minors handling.`,
  category: "image-provider",
  description: "Reminder that Google Flow refuses pictures of minors and tabgate handles it.",
  name: "Google Flow: minors",
  slug: "google-flow-minors",
});
