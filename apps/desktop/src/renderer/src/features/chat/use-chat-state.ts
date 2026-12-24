import { useLiveState } from "@/lib/use-live-state";
import type { ChatState } from "../../../../shared/chat";

export const useChatState = (savedState: ChatState): ChatState =>
  useLiveState(savedState, window.storypilot.chat);
