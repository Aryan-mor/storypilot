import "./zod-setup";
import { FLOW_PORT } from "./flow/flow-messages";
import { serveOrders } from "./flow/page/serve-orders";

// Chrome puts this script into every Flow tab, but it does nothing until the worker calls.
chrome.runtime.onConnect.addListener((port) => {
  if (port.name === FLOW_PORT) {
    serveOrders(port);
  }
});
