import { defineBuiltIn } from "./define-built-in";

export const CONTINUOUS_SEQUENCE_SKILL = defineBuiltIn({
  body: `- Each sequence is one continuous shot. It lasts until a new character enters, or the location or the topic changes. Then a new sequence starts.
- The left and right positions of the characters never swap inside a place and a story day. Say the position of each character in every sequence.
- A sequence is at most one clip long where it can. Longer ones split into chained clips of the same picture.
- A talking sequence never starts on a kiss or a closed mouth.
- The import rejects a script where a character moves from one side to the other.`,
  category: "sequence",
  description: "Use when you cut a script into sequences and place the characters in them.",
  name: "Continuous sequence and fixed positions",
  slug: "continuous-sequence",
});
