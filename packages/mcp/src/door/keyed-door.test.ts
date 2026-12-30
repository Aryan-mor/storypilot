import { describe, expect, it, vi } from "vitest";
import { openKeyedDoor } from "./keyed-door";
import type { TokenStore } from "./token";

const createMemoryStore = (saved?: string): TokenStore => {
  let token = saved;
  return {
    read: () => Promise.resolve(token),
    remove: () => {
      token = undefined;
      return Promise.resolve();
    },
    write: (created) => {
      token = created;
      return Promise.resolve();
    },
  };
};

const createServe = () => {
  const close = vi.fn(() => Promise.resolve());
  return { close, serve: vi.fn((_token: string) => Promise.resolve({ close })) };
};

describe("a keyed door", () => {
  it("is off without a saved token", async () => {
    const { serve } = createServe();
    const door = await openKeyedDoor(createMemoryStore(), serve);
    expect(door.status()).toEqual({ state: "off" });
    expect(door.current()).toBeUndefined();
    expect(serve).not.toHaveBeenCalled();
  });

  it("opens at once with a saved token", async () => {
    const { serve } = createServe();
    const door = await openKeyedDoor(createMemoryStore("saved"), serve);
    expect(door.status()).toEqual({ state: "on" });
    expect(door.current()?.token).toBe("saved");
  });

  it("closes and forgets the token when turned off", async () => {
    const { close, serve } = createServe();
    const store = createMemoryStore("saved");
    const door = await openKeyedDoor(store, serve);
    expect(await door.turnOff()).toEqual({ state: "off" });
    expect(close).toHaveBeenCalledOnce();
    expect(await store.read()).toBeUndefined();
  });

  it("serves with a new token after a renewal", async () => {
    const { serve } = createServe();
    const store = createMemoryStore("saved");
    const door = await openKeyedDoor(store, serve);
    await door.renewToken();
    const renewed = door.current()?.token;
    expect(renewed).not.toBe("saved");
    expect(await store.read()).toBe(renewed);
  });

  it("says why it could not open, and opens on the next try", async () => {
    const { serve } = createServe();
    serve.mockRejectedValueOnce(new Error("The port is taken"));
    const door = await openKeyedDoor(createMemoryStore("saved"), serve);
    expect(door.status()).toEqual({ problem: "The port is taken", state: "unavailable" });
    expect(await door.turnOn()).toEqual({ state: "on" });
  });
});
