import { AsyncEntry } from "@napi-rs/keyring";
import type { z } from "zod";

const SERVICE = "tabgate";

/** The part of a keychain entry that a store uses. */
export type KeychainEntry = Pick<AsyncEntry, "deletePassword" | "getSecret" | "setSecret">;

/** On Linux only the secret service, because the other store is emptied by a restart. */
const openEntry = (name: string): KeychainEntry =>
  new AsyncEntry(SERVICE, name, { linux: { store: "secret-service" } });

const toKeychainError = (cause: unknown): Error =>
  new Error(
    `The keychain of this computer cannot be used. ${cause instanceof Error ? cause.message : ""}`.trim(),
    { cause },
  );

const useKeychain = async <Result>(action: () => Promise<Result>): Promise<Result> => {
  try {
    return await action();
  } catch (error) {
    throw toKeychainError(error);
  }
};

const parseSaved = <Schema extends z.ZodType>(
  secret: readonly number[],
  schema: Schema,
): z.output<Schema> | undefined => {
  try {
    return schema.parse(JSON.parse(Buffer.from(secret).toString("utf8")));
  } catch {
    return undefined;
  }
};

/**
 * Keeps one secret in the keychain of the system, never in a file. Reading rejects when the keychain
 * cannot be read, so that a saved secret is not taken for a missing one and replaced.
 */
export const createKeychainStore = <Schema extends z.ZodType>(
  name: string,
  schema: Schema,
  open: (name: string) => KeychainEntry = openEntry,
) => ({
  read: (): Promise<undefined | z.output<Schema>> =>
    useKeychain(async () => {
      const secret = await open(name).getSecret();
      return secret ? parseSaved(secret, schema) : undefined;
    }),
  remove: (): Promise<void> =>
    useKeychain(async () => {
      await open(name).deletePassword();
    }),
  write: (value: z.output<Schema>): Promise<void> =>
    useKeychain(async () => {
      await open(name).setSecret(Buffer.from(JSON.stringify(value)));
    }),
});
