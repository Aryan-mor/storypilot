import type { WebSocket } from "ws";
import { openChannel } from "@packages/protocol/channel";
import type { JobOrder, JobReport } from "@packages/protocol/jobs";
import { HANDSHAKE_TIMEOUT_MS } from "@packages/protocol/limits";
import { extensionMessageSchema, type ExtensionMessage } from "@packages/protocol/messages";
import type { OnConnected, Peer } from "@packages/protocol/peer";
import { randomHex } from "@packages/protocol/proof";
import { Refusal } from "@packages/protocol/refusal";
import { toProblem } from "../problem";
import { proveBothSides, type ExtensionChannel } from "./handshake";
import { listen, type Listener } from "./listen";
import type { Pairing, PairingStore } from "./pairing";
import { createPairingCodes, type PairingCode } from "./pairing-code";

export type ExtensionStatus =
  { problem: string; state: "unavailable" } | { state: "connected" | "offline" | "unpaired" };

interface ExtensionLinkOptions {
  /** The program that listens. It is named when the port is taken. */
  hostName: string;
  onConnected: OnConnected<JobReport, JobOrder>;
  onStatus: (status: ExtensionStatus) => void;
  port: number;
  store: PairingStore;
}

export interface ExtensionLink {
  close: () => void;
  /** The port in use. It differs from the option when that is 0. */
  port: number;
  startPairing: () => PairingCode;
  status: () => ExtensionStatus;
  unpair: () => Promise<void>;
}

const passOn = (message: ExtensionMessage, peer: Peer<JobReport>): void => {
  switch (message.type) {
    case "alive": {
      return;
    }
    case "chatAnswerPart":
    case "chatFailed":
    case "chatOpened":
    case "chatStep":
    case "filePart":
    case "flowProjectOpened":
    case "pictureFailed":
    case "pictureFile":
    case "pictureStep": {
      peer.receive(message);
      return;
    }
    case "connect":
    case "pair":
    case "prove": {
      throw new Error(`Unexpected message: ${message.type}`);
    }
  }
};

const readUntilClosed = async (
  channel: ExtensionChannel,
  peer: Peer<JobReport>,
): Promise<never> => {
  try {
    for (;;) {
      passOn(await channel.receive(), peer);
    }
  } finally {
    peer.closed();
  }
};

/** Waits for the paired Chrome extension and lets nothing else in. */
export const openExtensionLink = async ({
  hostName,
  onConnected,
  onStatus,
  port,
  store,
}: ExtensionLinkOptions): Promise<ExtensionLink> => {
  const codes = createPairingCodes();
  let pairing = await store.read();
  let active: ExtensionChannel | undefined;
  let listener: Listener | undefined;
  let problem = "";

  const status = (): ExtensionStatus => {
    if (problem) {
      return { problem, state: "unavailable" };
    }
    if (active) {
      return { state: "connected" };
    }
    return { state: pairing ? "offline" : "unpaired" };
  };

  const setActive = (channel: ExtensionChannel | undefined): void => {
    const previous = active;
    active = channel;
    previous?.close();
    onStatus(status());
  };

  const setPairing = (next: Pairing | undefined): void => {
    pairing = next;
    active?.send({ type: "unpaired" });
    setActive(undefined);
  };

  const pair = async (channel: ExtensionChannel, origin: string, code: string): Promise<void> => {
    const refusal = codes.redeem(code);
    if (refusal) {
      throw new Refusal(refusal);
    }
    const next = { origin, secret: randomHex() };
    try {
      await store.write(next);
    } catch {
      throw new Refusal("notSaved");
    }
    setPairing(next);
    channel.send({ secret: next.secret, type: "paired" });
  };

  const receiveConnect = async (
    channel: ExtensionChannel,
    origin: string,
  ): Promise<ExtensionMessage> => {
    const first = await channel.receive();
    if (first.type !== "pair") {
      return first;
    }
    await pair(channel, origin, first.code);
    return channel.receive();
  };

  const authenticate = async (channel: ExtensionChannel, origin: string): Promise<void> => {
    const request = await receiveConnect(channel, origin);
    const expected = pairing;
    if (request.type !== "connect" || expected?.origin !== origin) {
      throw new Refusal("notPaired");
    }
    await proveBothSides(channel, expected.secret, request.nonce);
    if (pairing !== expected) {
      throw new Refusal("notPaired");
    }
  };

  const serve = async (socket: WebSocket, origin: string): Promise<void> => {
    const channel: ExtensionChannel = openChannel(socket, extensionMessageSchema);
    const deadline = setTimeout(channel.close, HANDSHAKE_TIMEOUT_MS);
    try {
      await authenticate(channel, origin);
      clearTimeout(deadline);
      channel.send({ type: "ready" });
      setActive(channel);
      await readUntilClosed(channel, onConnected(channel.send));
    } catch (error) {
      if (error instanceof Refusal) {
        channel.send({ reason: error.reason, type: "refused" });
      }
    } finally {
      clearTimeout(deadline);
      channel.close();
      if (active === channel) {
        setActive(undefined);
      }
    }
  };

  try {
    listener = await listen(port, hostName, (socket, origin) => {
      void serve(socket, origin);
    });
  } catch (error) {
    ({ problem } = toProblem(error));
  }

  return {
    close: () => listener?.close(),
    port: listener?.port ?? port,
    startPairing: codes.issue,
    status,
    unpair: async () => {
      codes.cancel();
      await store.remove();
      setPairing(undefined);
    },
  };
};
