const WARNINGS = [
  /unusual activity/i,
  /too many requests/i,
  /\b(?:limit|quota)\b.{0,40}\b(?:reached|exceeded|hit)\b/i,
  /\b(?:reached|exceeded|hit)\b.{0,40}\b(?:limit|quota)\b/i,
  /\b(?:suspended|blocked|restricted)\b/i,
] as const;

/** The first text in which a site asks the user to slow down or stop. */
export const findWarning = (texts: readonly string[]): string | undefined =>
  texts.find((text) => WARNINGS.some((warning) => warning.test(text)));
