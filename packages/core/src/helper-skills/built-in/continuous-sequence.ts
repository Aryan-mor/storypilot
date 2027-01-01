import { defineBuiltIn } from "./define-built-in";

export const CONTINUOUS_SEQUENCE_SKILL = defineBuiltIn({
  body: `- An explicit option, off by default. Turn it on only when the user wants one continuous shot of a scene instead of dialogue coverage. While it is on, it replaces the rule "cut on every speaker change" of the skill Dialogue coverage.
- Each sequence is one continuous shot. It lasts until a new character enters, or the location or the topic changes. Then a new sequence starts.
- The left and right positions of the characters never swap inside a place and a story day. Say the position of each character in every sequence.
- A sequence is at most one clip long where it can. Longer ones split into chained clips of the same picture.
- A talking sequence never starts on a kiss or a closed mouth.
- The import rejects a script where a character moves from one side to the other.`,
  category: "sequence",
  description:
    "Option, off by default: use only when the user asks for one continuous shot of a scene, with several speakers in it, instead of dialogue coverage.",
  isOnByDefault: false,
  name: "Continuous sequence and fixed positions (option)",
  slug: "continuous-sequence",
  version: 2,
});
