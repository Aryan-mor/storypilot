import { defineBuiltIn } from "./define-built-in";

export const HOOK_SKILL = defineBuiltIn({
  body: `- 0-3 s: open cold on a face with visible conflict or injustice, picture already moving, no setup or title card, no caption over the face. First spoken line <=9 words, starts by ~0.5 s, lips visible (3/4 front, mouth parted), not the cover headline.
- 3-8 s: raise the stakes: what this person loses right now.
- 8-15 s: promise the payoff with a visible next step.
- Episode 2+ pays off the previous cliffhanger in 0-3 s with no recap, followed by a "but / therefore" turn.
- Something changes every 10-15 s (write a turn map), with a mini-peak around 40-45 s.
- End on a cliffhanger (last frame is a face or reveal).
- Import warns when the first line starts after 3 s or the first 15 s hold no dialogue.`,
  category: "hook",
  checks: ["first-line-timing"],
  description:
    "Use when you write or change the first 10 to 15 seconds of an episode, or its turns and its peak.",
  name: "Hook: the first 15 seconds",
  slug: "hook-first-15-seconds",
});
