import { describe, expect, it } from "vitest";
import { tokenSchema } from "@packages/bridge/token";
import { createKeychainStore, type KeychainEntry } from "./keychain-store";

const TOKEN = "a".repeat(64);

const createKeychain = () => {
  const saved = new Map<string, number[]>();
  const open = (name: string): KeychainEntry => ({
    deletePassword: () => Promise.resolve(saved.delete(name)),
    getSecret: () => Promise.resolve(saved.get(name) ?? null),
    setSecret: (secret) => {
      saved.set(name, [...secret]);
      return Promise.resolve();
    },
  });
  return { open, saved };
};

const locked = (): never => {
  throw new Error("The collection is locked.");
};

describe("keychain store", () => {
  it("keeps a secret until it is removed", async () => {
    const { open } = createKeychain();
    const store = createKeychainStore("key", tokenSchema, open);
    expect(await store.read()).toBeUndefined();
    await store.write(TOKEN);
    expect(await store.read()).toBe(TOKEN);
    await store.remove();
    await store.remove();
    expect(await store.read()).toBeUndefined();
  });

  it("takes a value that does not fit for none", async () => {
    const { open, saved } = createKeychain();
    saved.set("key", [...Buffer.from("not a key")]);
    expect(await createKeychainStore("key", tokenSchema, open).read()).toBeUndefined();
  });

  it("fails, and does not take a secret for missing, when the keychain cannot be used", async () => {
    const store = createKeychainStore("key", tokenSchema, locked);
    await expect(store.read()).rejects.toThrow("The collection is locked.");
    await expect(store.write(TOKEN)).rejects.toThrow("keychain");
    await expect(store.remove()).rejects.toThrow("keychain");
  });
});
