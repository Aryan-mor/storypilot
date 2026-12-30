import { attempt } from "@packages/core/problem";
import {
  TABGATE_CHAT_MODEL,
  TABGATE_PICTURE_MODEL,
  TABGATE_URL,
} from "@packages/services/tabgate/address";
import { createTabgateClient, type GrantedKey } from "@packages/services/tabgate/tabgate-client";
import { tabgateInputSchema, type TabgateResult, type TabgateState } from "../../shared/tabgate";
import { createTurns } from "../services/in-turn";
import { connectProblem, createConnecting } from "./tabgate-connect";
import { readSituation } from "./tabgate-state";
import type { TabgateStore } from "./tabgate-store";

const POLL_MS = 1000;
/** The id of the key that tabgate offers for setting up by hand. */
const SETUP_APP_ID = "setup";

interface TabgateLinkTools {
  /** Where tabgate is looked for while no connection is saved. */
  address?: string;
  isRegistered: () => boolean;
  onChange: (state: TabgateState) => void;
  pollMs?: number;
  store: TabgateStore;
}

interface Connection {
  address: string;
  appId: string;
  chatModel?: string | undefined;
  key: string;
  pictureModel?: string | undefined;
}

/** A key of a connection names its app. */
const appIdOf = (key: string): string => /^tg_([0-9a-f]{16})_/.exec(key)?.[1] ?? SETUP_APP_ID;

const saveConnection = (
  store: TabgateStore,
  { address, appId, chatModel, key, pictureModel }: Connection,
): Promise<void> =>
  store.write({
    address,
    // eslint-disable-next-line @typescript-eslint/naming-convention -- the name in the saved file
    app_id: appId,
    chatModel: chatModel ?? TABGATE_CHAT_MODEL,
    key,
    pictureModel: pictureModel ?? TABGATE_PICTURE_MODEL,
  });

/** Removes the app in tabgate and here. */
const removeConnection = async (store: TabgateStore): Promise<void> => {
  const saved = await store.read();
  if (saved) {
    const client = createTabgateClient(saved);
    // Also without tabgate, or with a key that it keeps, this app forgets the key.
    await client
      .prove(saved.app_id)
      .then(client.disconnect)
      .catch(() => undefined);
  }
  await store.remove();
};

/** The connection with tabgate: how it is now, and every way to change it. */
export const createTabgateLink = ({
  address: defaultAddress = TABGATE_URL,
  isRegistered,
  onChange,
  pollMs = POLL_MS,
  store,
}: TabgateLinkTools) => {
  const inTurn = createTurns();
  let connectFailure = "";
  let shown = "";
  let version: string | null = null;

  const publish = (state: TabgateState): TabgateState => {
    const next = JSON.stringify(state);
    if (next !== shown) {
      shown = next;
      onChange(state);
    }
    return state;
  };

  const refresh = async (): Promise<TabgateState> => {
    const saved = await store.read();
    const address = saved?.address ?? defaultAddress;
    const read = await readSituation({ address, isRegistered }, saved);
    version = read.version;
    const found = read.situation;
    const hasConnection = saved !== undefined;
    const code = connecting.code();
    if (code !== undefined) {
      return publish({ code, hasConnection, state: "waiting" });
    }
    const situation =
      found.state === "notConnected" ? { ...found, problem: connectFailure } : found;
    return publish({ ...situation, hasConnection });
  };

  const keep = async (address: string, { appId, key }: GrantedKey): Promise<void> => {
    const saved = await store.read();
    await saveConnection(store, { ...saved, address, appId, key });
  };

  const connecting = createConnecting({
    inTurn,
    keep,
    onEnd: async (problem) => {
      connectFailure = problem;
      await refresh();
    },
    pollMs,
  });

  /** Runs a change of the connection, and then shows how things are. */
  const change = (work: () => Promise<void>): Promise<TabgateResult> =>
    attempt(() =>
      inTurn(async () => {
        await work();
        await refresh();
        return { ok: true as const };
      }),
    );

  return {
    cancelConnect: async (): Promise<void> => {
      await inTurn(async () => {
        connecting.cancel();
        await refresh();
      });
    },
    close: connecting.cancel,
    /** A removed connection is asked for again at its own address. */
    connect: (): Promise<TabgateResult> =>
      change(async () => {
        connectFailure = "";
        const saved = await store.read();
        try {
          await connecting.start(saved?.address ?? defaultAddress);
        } catch (error) {
          throw new Error(connectProblem(error), { cause: error });
        }
      }),
    disconnect: (): Promise<TabgateResult> =>
      change(async () => {
        connecting.forget();
        await removeConnection(store);
      }),
    read: (): Promise<TabgateState> => inTurn(refresh),
    /** Like `read`, with the version of the tabgate that answered. */
    readWithVersion: (): Promise<{ state: TabgateState; version: string | null }> =>
      inTurn(async () => {
        const state = await refresh();
        return { state, version };
      }),
    /** Saves only what the tabgate at that address accepts. */
    save: (input: unknown): Promise<TabgateResult> =>
      change(async () => {
        const entered = tabgateInputSchema.parse(input);
        const appId = appIdOf(entered.key);
        const client = createTabgateClient(entered);
        await client.hello();
        await client.prove(appId);
        await client.status();
        connecting.forget();
        connectFailure = "";
        await saveConnection(store, { ...entered, appId });
      }),
  };
};
export type TabgateLink = ReturnType<typeof createTabgateLink>;
