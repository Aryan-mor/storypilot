import { ipcMain } from "electron";
import type { ChatWriter } from "@packages/core/chat/chat-writer";
import type { ChatState } from "../../shared/chat";
import {
  CHAT_STATE_CHANNEL,
  CLEAR_CHAT_CHANNEL,
  READ_CHAT_CHANNEL,
  STOP_CHAT_CHANNEL,
} from "../../shared/chat-channels";
import { sendToWindows } from "../send-to-windows";

export const showChatState = (state: ChatState): void => {
  sendToWindows(CHAT_STATE_CHANNEL, state);
};

export const registerChatHandlers = (chat: ChatWriter): void => {
  ipcMain.handle(CLEAR_CHAT_CHANNEL, chat.clear);
  ipcMain.handle(READ_CHAT_CHANNEL, chat.state);
  ipcMain.handle(STOP_CHAT_CHANNEL, chat.stop);
};
