export const PAIRING_CODE_LENGTH = 6;

/** Time to finish the handshake before the socket is closed. */
export const HANDSHAKE_TIMEOUT_MS = 10_000;

/** Chrome stops a service worker whose socket is silent for 30 seconds. */
export const HEARTBEAT_MS = 20_000;

export const MAX_MESSAGE_BYTES = 64 * 1024;

export const MAX_PROMPT_LENGTH = 10_000;
export const MAX_PROBLEM_LENGTH = 500;
export const MAX_REFERENCES = 5;
export const MAX_ACCOUNTS = 5;
export const MAX_FILE_BYTES = 30 * 1024 * 1024;

/** A multiple of three, so each part is whole base64. A part then fits well inside one message. */
export const FILE_PART_BYTES = 30_000;
export const MAX_PART_LENGTH = (FILE_PART_BYTES / 3) * 4;

/** Gemini cuts off a message silently after about 32,000 characters. */
export const MAX_CHAT_PROMPT_LENGTH = 31_000;
export const MAX_ANSWER_LENGTH = 200_000;
/** In JSON a character takes six bytes at most, so each part fits in one message. */
export const ANSWER_PART_LENGTH = 10_000;
