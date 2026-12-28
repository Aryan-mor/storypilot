import { PassThrough } from "node:stream";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createAccountsFile } from "@packages/bridge/accounts-file";
import { createWarningLock } from "@packages/bridge/warnings/warning-lock";
import type { Bridge } from "../open-bridge";
import { readCommands } from "./read-commands";
import { runCommand } from "./run-command";

const written: string[] = [];
const write = (text: string): void => {
  written.push(text);
};

let bridge: Bridge;

const run = (line: string): Promise<void> => runCommand(line, bridge, write);

beforeEach(() => {
  written.length = 0;
  let saved: string[] = [];
  bridge = {
    accounts: {
      ...createAccountsFile("unused", "unused"),
      read: () => saved,
      write: (accounts) => {
        saved = accounts;
      },
    },
    api: {
      activity: () => ({ running: undefined, waiting: 0 }),
      close: vi.fn(),
      renewToken: vi.fn(() => Promise.resolve({ state: "on" as const })),
      setup: () => "Base URL: here",
      status: () => ({ state: "on" }),
      stop: vi.fn(),
      turnOff: vi.fn(),
      turnOn: vi.fn(),
    },
    close: vi.fn(),
    extension: {
      close: vi.fn(),
      port: 0,
      startPairing: () => ({ code: "123456", expiresAt: 0 }),
      status: () => ({ state: "offline" }),
      unpair: vi.fn(() => Promise.resolve()),
    },
    warnings: createWarningLock(),
  };
});

describe("commands", () => {
  it("shows the code, the setup text and the state", async () => {
    await run("pair");
    await run("setup");
    await run("status");
    expect(written.join("\n")).toContain("123456");
    expect(written).toContain("Base URL: here");
    expect(written).toContain("Chrome extension: paired, waiting for Chrome");
  });

  it("renews the key only for the two words", async () => {
    await run("  new   key ");
    expect(bridge.api.renewToken).toHaveBeenCalledOnce();
    await run("new");
    expect(bridge.api.renewToken).toHaveBeenCalledOnce();
  });

  it("lifts the warning of the named site only", async () => {
    bridge.warnings.lock("flow", "Unusual activity.");
    await run("unlock");
    await run("unlock gemini");
    expect(bridge.warnings.read("flow")).toBeDefined();
    await run("unlock flow");
    expect(bridge.warnings.read("flow")).toBeUndefined();
  });

  it("saves only email addresses as accounts", async () => {
    await run("accounts Someone@Example.com other@example.com");
    expect(bridge.accounts.read()).toEqual(["someone@example.com", "other@example.com"]);
    await run("accounts nobody");
    expect(bridge.accounts.read()).toHaveLength(2);
    await run("accounts all");
    expect(bridge.accounts.read()).toEqual([]);
  });

  it("answers an unknown word and writes a failure", async () => {
    await run("toString");
    bridge.api.setup = () => {
      throw new Error("Broken.");
    };
    await run("setup");
    expect(written).toEqual(['There is no such command. Type "help".', "Broken."]);
  });
});

describe("reading commands", () => {
  it("reads nothing without a terminal", async () => {
    const input = new PassThrough();
    const onLine = vi.fn(() => Promise.resolve());
    expect(readCommands(input, { onEnd: vi.fn(), onLine })).toBe(false);
    input.end("unlock flow\n");
    await new Promise((resolve) => setImmediate(resolve));
    expect(onLine).not.toHaveBeenCalled();
  });

  it("reads lines from a terminal", async () => {
    const input = Object.assign(new PassThrough(), { isTTY: true });
    const onLine = vi.fn(() => Promise.resolve());
    const onEnd = vi.fn();
    expect(readCommands(input, { onEnd, onLine })).toBe(true);
    input.end("status\n");
    await vi.waitFor(() => {
      expect(onEnd).toHaveBeenCalled();
      expect(onLine).toHaveBeenCalledWith("status");
    });
  });
});
