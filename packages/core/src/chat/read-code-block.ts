/** The closing fence is a line of its own, because a text inside the code can hold backticks. */
const CODE_BLOCK = /^[ \t]*```[^\n]*\n([\s\S]*?)^[ \t]*```[ \t]*$/m;

/** What is in the first code block of an answer, or the whole answer when it has none. */
export const readCodeBlock = (text: string): string => {
  const lines = text.replaceAll("\r\n", "\n");
  return (CODE_BLOCK.exec(lines)?.[1] ?? lines).trim();
};
