import { WebSocketServer, type WebSocket } from "ws";
import { APP_HOST } from "@packages/protocol/address";
import { MAX_MESSAGE_BYTES } from "@packages/protocol/limits";
import { portProblem } from "../port-problem";
import { extensionOriginSchema } from "./pairing";

export interface Listener {
  close: () => void;
  port: number;
}

/** Accepts sockets from Chrome extensions on this computer. Rejects when the port is taken. */
export const listen = (
  port: number,
  hostName: string,
  onSocket: (socket: WebSocket, origin: string) => void,
): Promise<Listener> => {
  const server = new WebSocketServer({
    host: APP_HOST,
    maxPayload: MAX_MESSAGE_BYTES,
    port,
    verifyClient: ({ origin }: { origin?: string }) =>
      extensionOriginSchema.safeParse(origin).success,
  });
  server.on("connection", (socket, { headers }) => {
    // `ws` closes a socket after an error, for example a message that is too big.
    socket.on("error", () => undefined);
    onSocket(socket, headers.origin ?? "");
  });

  const close = (): void => {
    for (const socket of server.clients) {
      socket.terminate();
    }
    server.close();
  };

  return new Promise((resolve, reject) => {
    server.on("error", (error) => {
      reject(portProblem(error, port, hostName));
    });
    server.once("listening", () => {
      const address = server.address();
      resolve({ close, port: typeof address === "object" && address ? address.port : port });
    });
  });
};
