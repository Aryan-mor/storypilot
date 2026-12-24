import { openChannel, type Channel, type ChannelSocket } from "@packages/protocol/channel";
import type { JobOrder, JobReport } from "@packages/protocol/jobs";
import { HANDSHAKE_TIMEOUT_MS, HEARTBEAT_MS } from "@packages/protocol/limits";
import {
  appMessageSchema,
  type AppMessage,
  type ExtensionMessage,
} from "@packages/protocol/messages";
import type { OnConnected, Peer } from "@packages/protocol/peer";
import { createProof, isProofValid, randomHex } from "@packages/protocol/proof";
import { Refusal } from "@packages/protocol/refusal";
import type { LinkState, PairProblem } from "./link-state";

type AppChannel = Channel<AppMessage, ExtensionMessage>;

interface SecretStore {
  read: () => Promise<string | undefined>;
  remove: () => Promise<void>;
  write: (secret: string) => Promise<void>;
}

interface AppLinkOptions {
  onConnected: OnConnected<JobOrder, JobReport>;
  onState: (state: LinkState) => void;
  /** Resolves with an open socket. Rejects when the app is not running. */
  openSocket: () => Promise<ChannelSocket>;
  store: SecretStore;
}

interface AppLink {
  /** Does nothing when already connected. Never rejects. */
  connect: () => Promise<void>;
  /** Undefined when the pairing worked. */
  pair: (code: string) => Promise<PairProblem | undefined>;
}

/** The next message, which must be of the given type. */
const expect = async <Type extends AppMessage["type"]>(
  channel: AppChannel,
  type: Type,
): Promise<Extract<AppMessage, { type: Type }>> => {
  const message = await channel.receive();
  if (message.type === "refused") {
    throw new Refusal(message.reason);
  }
  const isExpected = (candidate: AppMessage): candidate is Extract<AppMessage, { type: Type }> =>
    candidate.type === type;
  if (!isExpected(message)) {
    throw new Error(`Unexpected message: ${message.type}`);
  }
  return message;
};

/** The extension proves itself only after the app did. */
const proveBothSides = async (channel: AppChannel, secret: string): Promise<void> => {
  const nonce = randomHex();
  channel.send({ nonce, type: "connect" });
  const challenge = await expect(channel, "challenge");
  const nonces = { app: challenge.nonce, extension: nonce };
  if (!(await isProofValid(secret, "app", nonces, challenge.proof))) {
    throw new Refusal("notPaired");
  }
  channel.send({ proof: await createProof(secret, "extension", nonces), type: "prove" });
  await expect(channel, "ready");
};

/** Hands over the app's orders until the app removes the pairing. Rejects when the app closes. */
const workUntilUnpaired = async (channel: AppChannel, peer: Peer<JobOrder>): Promise<void> => {
  for (;;) {
    const message = await channel.receive();
    switch (message.type) {
      case "chatStart":
      case "chatStop":
      case "filePart":
      case "pictureStart":
      case "pictureStop": {
        peer.receive(message);
        break;
      }
      case "unpaired": {
        return;
      }
      case "challenge":
      case "paired":
      case "ready":
      case "refused": {
        throw new Error(`Unexpected message: ${message.type}`);
      }
    }
  }
};

const toPairProblem = (error: unknown): PairProblem =>
  error instanceof Refusal ? error.reason : "appClosed";

/** Keeps one connection to the app and makes sure it really is the paired app. */
export const createAppLink = ({
  onConnected,
  onState,
  openSocket,
  store,
}: AppLinkOptions): AppLink => {
  let active: AppChannel | undefined;
  let lastTurn: Promise<unknown> = Promise.resolve();

  const inTurn = <Result>(action: () => Promise<Result>): Promise<Result> => {
    const turn = lastTurn.then(action);
    lastTurn = turn.catch(() => undefined);
    return turn;
  };

  const stayConnected = async (channel: AppChannel): Promise<void> => {
    const heartbeat = setInterval(() => {
      channel.send({ type: "alive" });
    }, HEARTBEAT_MS);
    const peer = onConnected(channel.send);
    let state: LinkState = "offline";
    try {
      await workUntilUnpaired(channel, peer);
      await store.remove();
      state = "unpaired";
    } catch {
      // The app closed.
    }
    clearInterval(heartbeat);
    peer.closed();
    channel.close();
    if (active === channel) {
      active = undefined;
      onState(state);
    }
  };

  const open = async (readSecret: (channel: AppChannel) => Promise<string>): Promise<void> => {
    const channel: AppChannel = openChannel(await openSocket(), appMessageSchema);
    const deadline = setTimeout(channel.close, HANDSHAKE_TIMEOUT_MS);
    try {
      await proveBothSides(channel, await readSecret(channel));
    } catch (error) {
      channel.close();
      throw error;
    } finally {
      clearTimeout(deadline);
    }
    active = channel;
    onState("connected");
    void stayConnected(channel);
  };

  const connect = async (): Promise<void> => {
    if (active) {
      return;
    }
    const secret = await store.read();
    if (secret === undefined) {
      onState("unpaired");
      return;
    }
    try {
      await open(() => Promise.resolve(secret));
    } catch (error) {
      onState(toPairProblem(error) === "notPaired" ? "unpaired" : "offline");
    }
  };

  const pair = async (code: string): Promise<PairProblem | undefined> => {
    active?.close();
    active = undefined;
    try {
      await open(async (channel) => {
        channel.send({ code, type: "pair" });
        const { secret } = await expect(channel, "paired");
        await store.write(secret);
        return secret;
      });
      return undefined;
    } catch (error) {
      return toPairProblem(error);
    }
  };

  return { connect: () => inTurn(connect), pair: (code) => inTurn(() => pair(code)) };
};
