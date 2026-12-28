import "./zod-setup";
import { APP_URL } from "@packages/protocol/address";
import { connectDesks } from "./desk/connect-desks";
import { clickInTab, holdDebugger, releaseDebugger } from "./flow/debugger-click";
import {
  debuggerRequestSchema,
  type ClickResult,
  type DebuggerRequest,
} from "./flow/flow-messages";
import { createAppLink } from "./link/app-link";
import { LINK_STATE_KEY } from "./link/link-state";
import { popupMessageSchema } from "./link/popup-messages";
import { protectSecret, readSecret, removeSecret, writeSecret } from "./link/secret-store";

const RECONNECT_ALARM = "reconnect";
/** The shortest period Chrome allows. */
const RECONNECT_MINUTES = 0.5;

const openSocket = (): Promise<WebSocket> =>
  new Promise((resolve, reject) => {
    const socket = new WebSocket(APP_URL);
    socket.addEventListener("open", () => {
      resolve(socket);
    });
    socket.addEventListener("error", () => {
      reject(new Error("The program is not running."));
    });
  });

const link = createAppLink({
  onConnected: connectDesks,
  onState: (state) => {
    void chrome.storage.session.set({ [LINK_STATE_KEY]: state });
  },
  openSocket,
  store: { read: readSecret, remove: removeSecret, write: writeSecret },
});

const connect = (): void => {
  void link.connect();
};

const doForPage = (tabId: number, request: DebuggerRequest): Promise<void> => {
  switch (request.type) {
    case "holdDebugger": {
      return holdDebugger(tabId);
    }
    case "releaseDebugger": {
      return releaseDebugger(tabId);
    }
    case "clickAt": {
      return clickInTab(tabId, request.x, request.y);
    }
  }
};

// Chrome starts the worker for these events only when they are registered right away.
chrome.runtime.onStartup.addListener(connect);
chrome.runtime.onInstalled.addListener(connect);
chrome.alarms.onAlarm.addListener(connect);
chrome.runtime.onMessage.addListener((rawMessage: unknown, sender, sendResponse) => {
  const request = debuggerRequestSchema.safeParse(rawMessage);
  if (request.success) {
    const tabId = sender.tab?.id;
    if (tabId === undefined) {
      sendResponse({ ok: false } satisfies ClickResult);
      return false;
    }
    doForPage(tabId, request.data)
      .then(() => {
        sendResponse({ ok: true } satisfies ClickResult);
      })
      .catch(() => {
        sendResponse({ ok: false } satisfies ClickResult);
      });
    return true;
  }
  const message = popupMessageSchema.safeParse(rawMessage);
  if (!message.success) {
    return false;
  }
  const answer = message.data.type === "pair" ? link.pair(message.data.code) : link.connect();
  void answer.then(sendResponse);
  return true;
});

void protectSecret();
void chrome.alarms.create(RECONNECT_ALARM, { periodInMinutes: RECONNECT_MINUTES });
connect();
