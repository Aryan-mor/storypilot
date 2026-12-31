import { defineBuiltIn } from "./define-built-in";

export const WRITING_SKILL = defineBuiltIn({
  body: `- Write the story in English first, then translate it to the other languages.
- A translation is not word for word. Keep the meaning, the feeling and the length of each line.
- Persian lines and subtitles are natural, spoken, colloquial Persian, as people talk, never a literal translation and never the stiff written style.
- Keep every line short enough to be read on the screen as it is spoken.`,
  category: "subtitles",
  description:
    "Use when you write the first language of a script, or translate lines and subtitles.",
  name: "Writing: English first, natural Persian",
  slug: "writing-english-first-colloquial-persian",
});
