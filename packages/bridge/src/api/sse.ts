import type { ServerResponse } from "node:http";

const KEEP_ALIVE_MS = 15_000;

export interface SseEvent {
  data: string;
  event?: string;
}

/** Opens the answer at once and keeps it alive, because Gemini can take minutes. */
export const openStream = (response: ServerResponse): ((events: readonly SseEvent[]) => void) => {
  response.writeHead(200, {
    "Cache-Control": "no-cache",
    "Content-Type": "text/event-stream",
  });
  const keepAlive = (): void => {
    response.write(": waiting\n\n");
  };
  keepAlive();
  const timer = setInterval(keepAlive, KEEP_ALIVE_MS);
  response.once("close", () => {
    clearInterval(timer);
  });

  return (events) => {
    clearInterval(timer);
    for (const { data, event } of events) {
      response.write(`${event ? `event: ${event}\n` : ""}data: ${data}\n\n`);
    }
    response.end();
  };
};
