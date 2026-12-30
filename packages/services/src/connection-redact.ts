const MIN_SECRET_LENGTH = 4;
const REDACTED = "[redacted]";

const piecesOf = (secret: string): string[] => {
  const trimmed = secret.trim();
  if (trimmed.length < MIN_SECRET_LENGTH) {
    return [];
  }
  const pieces = [trimmed];
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (parsed && typeof parsed === "object" && "private_key" in parsed) {
      const key = parsed.private_key;
      if (typeof key === "string" && key.length >= MIN_SECRET_LENGTH) {
        pieces.push(key);
      }
    }
  } catch {
    // Not a JSON key file.
  }
  return pieces;
};

/** Removes keys and tokens from text that may be shown, logged or returned to an agent. */
export const redactSecrets = (text: string, secrets: readonly string[]): string => {
  const pieces = [...new Set(secrets.flatMap(piecesOf))].sort((a, b) => b.length - a.length);
  return pieces.reduce((current, piece) => current.replaceAll(piece, REDACTED), text);
};
