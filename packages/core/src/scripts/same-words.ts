/** The same words, whatever the case or the spaces around them. */
export const sameWords = (first: string, second: string): boolean =>
  first.trim().toLowerCase() === second.trim().toLowerCase();
