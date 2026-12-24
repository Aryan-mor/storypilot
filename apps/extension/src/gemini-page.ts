import "./zod-setup";
import { GEMINI_PORT } from "./gemini/gemini-messages";
import { serveChat } from "./gemini/page/serve-chat";

// Chrome puts this script into every Gemini tab, but it does nothing until the worker calls.
chrome.runtime.onConnect.addListener((port) => {
  if (port.name === GEMINI_PORT) {
    serveChat(port);
  }
});
