import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Pairing, PairingStore } from "@packages/bridge/extension-link/pairing";
import type { TokenStore } from "@packages/bridge/token";
import { APP_HOST } from "@packages/protocol/address";
import { openBridge, type Bridge, type BridgeOptions } from "./open-bridge";

const createMemoryStore = <Value>() => {
  let saved: undefined | Value;
  return {
    read: () => Promise.resolve(saved),
    remove: () => {
      saved = undefined;
      return Promise.resolve();
    },
    write: (value: Value) => {
      saved = value;
      return Promise.resolve();
    },
  };
};

let folder: string;
let pairingStore: PairingStore;
let tokenStore: TokenStore;
let bridge: Bridge | undefined;
let blocker: Server | undefined;

const open = async (changes: Partial<BridgeOptions> = {}): Promise<Bridge> => {
  bridge = await openBridge({
    apiPort: 0,
    extensionPort: 0,
    folder,
    pairingStore,
    tokenStore,
    ...changes,
  });
  return bridge;
};

const takePort = async (): Promise<number> => {
  const server = createServer();
  blocker = server;
  await new Promise<void>((resolve) => server.listen(0, APP_HOST, resolve));
  const address = server.address();
  return typeof address === "object" && address ? address.port : 0;
};

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "tabgate-"));
  pairingStore = createMemoryStore<Pairing>();
  tokenStore = createMemoryStore<string>();
});

afterEach(async () => {
  await bridge?.close();
  bridge = undefined;
  blocker?.close();
  blocker = undefined;
  rmSync(folder, { force: true, recursive: true });
});

describe("bridge", () => {
  it("makes a key at the first start and keeps it", async () => {
    const first = await open();
    expect(first.api.status()).toEqual({ state: "on" });
    expect(first.extension.status()).toEqual({ state: "unpaired" });
    const key = await tokenStore.read();
    expect(first.api.setup()).toContain(key);
    await first.close();
    await open();
    expect(await tokenStore.read()).toBe(key);
  });

  it("keeps warnings and accounts over a restart", async () => {
    const first = await open();
    first.warnings.lock("flow", "Unusual activity.");
    first.accounts.write(["someone@example.com"]);
    await first.close();
    const second = await open();
    expect(second.warnings.read("flow")).toBe("Unusual activity.");
    expect(second.accounts.read()).toEqual(["someone@example.com"]);
  });

  it.each(["apiPort", "extensionPort"] as const)("says when the %s is taken", async (port) => {
    const taken = await takePort();
    await expect(open({ [port]: taken })).rejects.toThrow(`port ${taken}`);
  });

  it("makes no key when the extension cannot be reached", async () => {
    await expect(open({ extensionPort: await takePort() })).rejects.toThrow("tabgate");
    expect(await tokenStore.read()).toBeUndefined();
  });

  it("does not replace a key that cannot be read", async () => {
    const broken: TokenStore = {
      read: () => Promise.reject(new Error("The keychain is locked.")),
      remove: () => Promise.reject(new Error("Not expected.")),
      write: () => Promise.reject(new Error("Not expected.")),
    };
    await expect(open({ tokenStore: broken })).rejects.toThrow("The keychain is locked.");
  });

  it("does not start when the key cannot be saved", async () => {
    const full: TokenStore = {
      ...createMemoryStore<string>(),
      write: () => Promise.reject(new Error("The keychain is full.")),
    };
    await expect(open({ tokenStore: full })).rejects.toThrow("The keychain is full.");
  });
});
