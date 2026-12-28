import type { Site, WarningLock } from "@packages/bridge/warnings/warning-lock";
import type { ChatWriter } from "@packages/core/chat/chat-writer";
import type { PictureMaker } from "@packages/core/pictures/picture-maker";
import type { PictureQueue } from "@packages/core/storyboard/picture-queue";

interface WarnedWork {
  chat: Pick<ChatWriter, "clear" | "state">;
  pictures: Pick<PictureMaker, "clear" | "state">;
  queue: Pick<PictureQueue, "clear" | "state">;
  warnings: Pick<WarningLock, "unlock">;
}

/**
 * Lifts the warning of a site, also where the app's own work still keeps it. Other failures that
 * are shown there stay.
 */
export const createSiteUnlock = ({ chat, pictures, queue, warnings }: WarnedWork) => {
  const clearGemini = (): void => {
    const state = chat.state();
    if (state.state === "failed" && state.isWarning) {
      chat.clear();
    }
  };

  const clearFlow = (): void => {
    const paused = queue.state();
    if (paused.state === "paused" && paused.isWarning) {
      queue.clear();
    }
    const picture = pictures.state();
    if (picture.state === "failed" && picture.isWarning) {
      pictures.clear();
    }
  };

  return (site: Site): void => {
    if (site === "gemini") {
      clearGemini();
    } else {
      clearFlow();
    }
    warnings.unlock(site);
  };
};
