import type { z } from "zod";

/** The part of a WebSocket that Chrome and the `ws` package share. */
export interface ChannelSocket {
  addEventListener: ((type: "close", listener: () => void) => void) &
    ((type: "message", listener: (event: { data: unknown }) => void) => void);
  close: () => void;
  send: (text: string) => void;
}

export interface Channel<Incoming, Outgoing> {
  close: () => void;
  /** The next message. Rejects once the socket is closed. */
  receive: () => Promise<Incoming>;
  send: (message: Outgoing) => void;
}

const parseJson = (text: unknown): unknown => {
  try {
    return typeof text === "string" ? JSON.parse(text) : undefined;
  } catch {
    return undefined;
  }
};

/** Reads checked messages one at a time. A message that does not fit the schema closes the socket. */
export const openChannel = <Schema extends z.ZodType, Outgoing>(
  socket: ChannelSocket,
  incoming: Schema,
): Channel<z.output<Schema>, Outgoing> => {
  const received: z.output<Schema>[] = [];
  let waiting: PromiseWithResolvers<z.output<Schema>> | undefined;
  let isClosed = false;

  const close = (): void => {
    if (isClosed) {
      return;
    }
    isClosed = true;
    waiting?.reject(new Error("The connection closed."));
    socket.close();
  };

  socket.addEventListener("close", close);
  socket.addEventListener("message", ({ data }) => {
    const message = incoming.safeParse(parseJson(data));
    if (!message.success) {
      close();
    } else if (waiting) {
      waiting.resolve(message.data);
      waiting = undefined;
    } else {
      received.push(message.data);
    }
  });

  return {
    close,
    receive: () => {
      const next = received.shift();
      if (next !== undefined) {
        return Promise.resolve(next);
      }
      if (isClosed) {
        return Promise.reject(new Error("The connection closed."));
      }
      waiting = Promise.withResolvers();
      return waiting.promise;
    },
    send: (message) => {
      if (!isClosed) {
        socket.send(JSON.stringify(message));
      }
    },
  };
};
