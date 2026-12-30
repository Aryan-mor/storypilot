import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { useChatState } from "@/features/chat/use-chat-state";
import { usePictureState } from "@/features/pictures/use-picture-state";
import { useQueueState } from "@/features/storyboard/use-queue-state";
import type { ChatState } from "../../../../shared/chat";
import type { PictureState } from "../../../../shared/pictures";
import type { QueueState } from "../../../../shared/storyboard";

/** The jobs of the app that write and draw. */
export interface Work {
  chat: ChatState;
  picture: PictureState;
  queue: QueueState;
}

export const readWork = async (): Promise<Work> => {
  const [chat, picture, queue] = await Promise.all([
    window.storypilot.chat.read(),
    window.storypilot.pictures.read(),
    window.storypilot.storyboard.read(),
  ]);
  return { chat, picture, queue };
};

/** Follows the work, and loads the page again when it saved something. */
export const useWork = (saved: Work): { isBusy: boolean; work: Work } => {
  const router = useRouter();
  const chat = useChatState(saved.chat);
  const picture = usePictureState(saved.picture);
  const queue = useQueueState(saved.queue);
  // One job at a time.
  const isBusy =
    picture.state === "working" || chat.state === "working" || queue.state === "drawing";

  useEffect(() => {
    if (picture.state === "done") {
      void router.invalidate();
    }
  }, [picture, router]);

  // Each step of the queue or of a message can save something, also a step that then fails.
  useEffect(() => {
    void router.invalidate();
  }, [chat, queue, router]);

  return { isBusy, work: { chat, picture, queue } };
};
