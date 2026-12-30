import type { z } from "zod";
import {
  hasPendingPosts,
  mustShowPendingChannels,
  releasePendingPosts,
} from "@packages/core/publish/connection-rules";
import type { Database } from "@packages/db/database";
import { createPostizClient, type PostizClient } from "@packages/social/postiz";
import { postizInputSchema, type PostizView } from "../../shared/publish";
import { createEncryptedStore } from "../encrypted-store";

export interface PostizLink {
  address: () => string | undefined;
  client: () => PostizClient;
  /** The saved address and key. Undefined when Postiz is not connected. Never sent to the UI. */
  connection: () => { address: string; key: string } | undefined;
  connect: (input: z.output<typeof postizInputSchema>) => Promise<void>;
  /** Returns false when posts wait and it is not forced. */
  disconnect: (isForced: boolean) => Promise<boolean>;
  isConnected: () => boolean;
  view: () => Promise<PostizView>;
}

/** The address and key of the user's Postiz, in one encrypted file. */
export const openPostizLink = async (db: Database): Promise<PostizLink> => {
  const store = createEncryptedStore("postiz.bin", postizInputSchema);
  let current = await store.read();

  const client = (): PostizClient => {
    if (!current) {
      throw new Error("Connect Postiz on the Accounts page first");
    }
    return createPostizClient(current);
  };

  return {
    address: () => current?.address,
    client,
    connection: () => current,
    connect: async (input) => {
      // Saved only after Postiz accepted the key.
      const channels = await createPostizClient(input).channels();
      mustShowPendingChannels(
        db,
        channels.map(({ id }) => id),
      );
      await store.write(input);
      current = input;
    },
    disconnect: async (isForced) => {
      if (!isForced && hasPendingPosts(db)) {
        return false;
      }
      await store.remove();
      current = undefined;
      releasePendingPosts(db);
      return true;
    },
    isConnected: () => current !== undefined,
    view: async () => {
      const view = { address: current?.address ?? "", channels: [], problem: "" };
      if (!current) {
        return { ...view, isConnected: false };
      }
      try {
        return { ...view, channels: await client().channels(), isConnected: true };
      } catch (error) {
        const problem = error instanceof Error ? error.message : String(error);
        return { ...view, isConnected: true, problem };
      }
    },
  };
};
