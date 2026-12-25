/** Flow gets a prompt as one line, because that is how the prompts were tried. */
export const oneLine = (lines: readonly string[]): string =>
  lines.join(" ").replaceAll(/\s+/g, " ");
