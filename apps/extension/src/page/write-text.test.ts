import { describe, expect, it } from "vitest";
import { hasSameLines } from "./write-text";

const PROMPT = 'Title: نامه\n\nThe form is:\n{\n  "hook": "..."\n}';

describe("hasSameLines", () => {
  it("ignores the empty lines and indents that an editor changes", () => {
    const shown = 'Title: نامه\n\n\n\nThe form is:\n\n{\n\n"hook": "..."\n\n}\n';
    expect(hasSameLines(shown, PROMPT)).toBe(true);
  });

  it("notices lines that were joined", () => {
    expect(hasSameLines(PROMPT.replaceAll("\n", ""), PROMPT)).toBe(false);
  });

  it("notices a line that was lost", () => {
    expect(hasSameLines(PROMPT.replace("{\n", ""), PROMPT)).toBe(false);
  });
});
