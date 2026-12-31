import { defineBuiltIn } from "./define-built-in";

export const PACING_SKILL = defineBuiltIn({
  body: `- No silent stretch longer than 3 to 4 seconds: somebody speaks, or the picture and the sound make an event. A silent kiss or a long look is cut short.
- Fast style: little narrator, more motion, fast dialogue in short sentences.
- An episode runs 60 to 120 seconds.
- The import warns about every run of sequences or shots with no spoken line that lasts longer than 4 seconds.`,
  category: "script",
  checks: ["silent-stretch"],
  description: "Use when you decide how long a shot, a silent moment or a whole episode is.",
  name: "Pacing: no long silence",
  slug: "pacing-no-long-silence",
});
