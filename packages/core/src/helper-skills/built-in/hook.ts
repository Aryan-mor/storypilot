import { defineBuiltIn } from "./define-built-in";

export const HOOK_SKILL = defineBuiltIn({
  body: `- 0-3 s: a face and a visible conflict or injustice. No setup and no slow establishing shot. The first spoken line has at most 9 words, and the picture is already moving.
- 3-8 s: the stakes. Show what the person can lose and who stands against them.
- 8-15 s: promise the next step, so the viewer knows what they wait for.
- Episode 2 and later open by paying off the cliffhanger of the episode before. No recap.
- Something visibly changes every 10 to 15 seconds (a new beat, angle, place or reveal), and a bigger turn, secret, threat or reveal lands every 15 to 20 seconds.
- Put a mini-peak at about 40 to 45 seconds.
- End on a cliffhanger.
- The import warns when the first spoken line starts after 3 seconds, or when the first 15 seconds hold no dialogue of a character.`,
  category: "hook",
  checks: ["first-line-timing"],
  description:
    "Use when you write or change the first 10 to 15 seconds of an episode, or its turns and its peak.",
  name: "Hook: the first 15 seconds",
  slug: "hook-first-15-seconds",
});
