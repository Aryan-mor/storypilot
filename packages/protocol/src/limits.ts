export const PAIRING_CODE_LENGTH = 6;

/** Time to finish the handshake before the socket is closed. */
export const HANDSHAKE_TIMEOUT_MS = 10_000;

/** Chrome stops a service worker whose socket is silent for 30 seconds. */
export const HEARTBEAT_MS = 20_000;

export const MAX_MESSAGE_BYTES = 64 * 1024;

export const MAX_PROMPT_LENGTH = 4000;
export const MAX_PROBLEM_LENGTH = 500;
export const MAX_REFERENCES = 5;
export const MAX_FILE_BYTES = 30 * 1024 * 1024;

/** A multiple of three, so each part is whole base64. A part then fits well inside one message. */
export const FILE_PART_BYTES = 30_000;
export const MAX_PART_LENGTH = (FILE_PART_BYTES / 3) * 4;
