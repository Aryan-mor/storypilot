export const CHAT_STEPS = ["opening", "preparing", "answering"] as const;
export type ChatStep = (typeof CHAT_STEPS)[number];
