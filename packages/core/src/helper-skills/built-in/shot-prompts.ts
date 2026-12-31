import { defineBuiltIn } from "./define-built-in";

export const SHOT_PROMPTS_SKILL = defineBuiltIn({
  body: `- Write one Scene Master for each scene: the place, the light, the time of day, where the characters stand and what is around them. Every shot of the scene starts from it.
- A shot prompt is short, 2 to 3 sentences: the framing, who does what, and the one feeling. It does not repeat the Scene Master.
- Call characters by name. Their faces and clothes come from their reference pictures.
- One still moment for each shot, with no change from one state to another.`,
  category: "sequence",
  description:
    "Use when you write the pictures of a script: the Scene Master and the prompt of each shot.",
  name: "Shot prompts: one Scene Master, short prompts",
  slug: "shot-prompts-scene-master",
});
