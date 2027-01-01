import { defineBuiltIn } from "./define-built-in";

export const DIALOGUE_COVERAGE_SKILL = defineBuiltIn({
  body: `- Cut on every speaker change: one shot for each speaker turn (a speaker's consecutive lines may share one). A talking shot shows only the speaker.
- Frame the speaker in a close-up or medium close-up, or over the shoulder of the listener, who is seen from behind with no face. Never two talking faces.
- A wide establishing shot opens each new place or time of day. The video dips to black there.
- Reaction shots of the listener, 1 to 2 seconds, no line, where a line lands: a look, a blink, a nod, lips closed.
- Entrances, exits, sitting and standing happen on screen, in a shot of their own.
- Shot continuity: a new shot continues the state of the one before (positions, clothes, things in hands, doors, damage, light). Nothing pops in or out.
- Each character keeps their side of the screen in a place and a day (180-degree rule).
- A talking shot never starts on a kiss or a closed mouth.`,
  category: "sequence",
  checks: ["dialogue-coverage"],
  description:
    "Use when you cut a script into shots: who is seen in each shot, how every line is covered, how a place opens and how a shot follows the one before.",
  name: "Dialogue coverage: cut on every speaker change",
  slug: "dialogue-coverage",
});
