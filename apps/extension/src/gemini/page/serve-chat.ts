import {
  chatOrderSchema,
  splitAnswer,
  type ChatOrder,
  type GeminiChatPath,
} from "@packages/protocol/chat";
import type { ChatStep } from "@packages/protocol/chat-steps";
import { createPageJob } from "../../page/page-job";
import type { GeminiPageMessage } from "../gemini-messages";
import { openChat } from "./open-chat";
import { readAnswer } from "./read-answer";
import { sendMessage } from "./send-message";
import { waitForAnswer } from "./wait-for-answer";

const BANNER_TEXTS = {
  answering: "Gemini is answering StoryPilot. Leave this tab open.",
  opening: "StoryPilot is opening its chat.",
  preparing: "StoryPilot is writing the message. Please do not type here.",
} as const satisfies Record<ChatStep, string>;

/** Sends the one message that this connection is for. Closing the connection stops the work. */
export const serveChat = (port: chrome.runtime.Port): void => {
  const job = createPageJob<ChatStep, GeminiPageMessage>({
    bannerTexts: BANNER_TEXTS,
    port,
    toFailed: (failure) => ({ ...failure, type: "chatFailed" }),
    toStep: (id, step) => ({ id, step, type: "chatStep" }),
  });

  const work = ({ id, prompt }: Extract<ChatOrder, { type: "chatStart" }>): Promise<void> =>
    job.run(id, async ({ onStep, send, signal }) => {
      onStep("opening");
      await openChat(signal);
      onStep("preparing");
      const marker = `StoryPilot message ${id.slice(0, 8)}`;
      await sendMessage(prompt, marker, signal);
      onStep("answering");
      const onChat = (path: GeminiChatPath): void => {
        send({ id, path, type: "chatOpened" });
      };
      const answer = await waitForAnswer(marker, onChat, signal);
      for (const part of splitAnswer(await readAnswer(answer, signal))) {
        send({ ...part, id, type: "chatAnswerPart" });
      }
    });

  port.onMessage.addListener((raw: unknown) => {
    const order = chatOrderSchema.parse(raw);
    if (order.type === "chatStop") {
      job.stop();
    } else {
      void work(order);
    }
  });
  port.postMessage({ type: "ready" } satisfies GeminiPageMessage);
};
