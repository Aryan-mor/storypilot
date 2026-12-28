import type { ChromeJobs } from "@packages/bridge/extension-link/chrome-jobs";
import { startGeminiJob } from "@packages/bridge/gemini/gemini-job";
import type { ChatSource } from "./chat-source";

/** Has Gemini answer in the story's chat, through the Chrome extension. */
export const createGeminiSource = (chrome: ChromeJobs): ChatSource => ({
  start: ({ prompt, target: { chat, onOpened } }, hooks) =>
    startGeminiJob(chrome, { chat: chat ?? undefined, prompt }, { ...hooks, onOpened }),
});
