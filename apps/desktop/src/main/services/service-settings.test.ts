import { describe, expect, it, vi } from "vitest";
import type { ServiceStore } from "@packages/services/settings";
import type { VoiceSettings } from "@packages/voice/settings";
import type { ServiceInput } from "../../shared/services";
import { loadServices } from "./load-services";
import { createSavedState } from "./saved-state";
import {
  chooseService,
  chosenVoice,
  dropPlugin,
  EMPTY_STORE,
  removeService,
  saveService,
  toView,
  type Change,
} from "./service-settings";

const ID = "3f0c4b1e-8f3a-4c57-9f0e-2d7b8a6c5e41";
const input: ServiceInput = {
  baseUrl: "https://a.example.com/v1",
  command: "",
  name: "Mine",
  secret: "saved-key",
  type: "custom",
};

const storeOf = (change: Change): ServiceStore => {
  if (!change.ok) {
    throw new Error(change.problem);
  }
  return change.store;
};

const saved = storeOf(saveService(EMPTY_STORE, input, ID));
const edit = (part: Partial<ServiceInput>): Change =>
  saveService(saved, { ...input, id: ID, secret: "", ...part }, "unused");
const secretOf = (change: Change) => storeOf(change).services.map((service) => ({ ...service }));
const chosen = storeOf(chooseService(saved, [], "picture", { modelId: "m", serviceId: ID }));

describe("saved services", () => {
  it("never shows the key", () => {
    expect(JSON.stringify(toView(saved, []))).not.toContain("saved-key");
  });

  it("keeps the saved key when the form leaves it empty", () => {
    expect(secretOf(edit({ name: "Other" }))).toMatchObject([{ secret: "saved-key" }]);
  });

  it("does not send the saved key to another address or type", () => {
    expect(secretOf(edit({ baseUrl: "https://b.example.com/v1" }))).toMatchObject([{ secret: "" }]);
    expect(edit({ type: "openai" })).toMatchObject({ ok: false });
  });

  it("shows Chrome as the choice of who chose nothing", () => {
    expect(toView(EMPTY_STORE, []).choices).toEqual({
      chat: { modelId: "", serviceId: "gemini" },
      picture: { modelId: "", serviceId: "flow" },
    });
  });

  it.each([
    ["an unknown service", "chat", { modelId: "m", serviceId: "nobody" }],
    ["a built-in that cannot do it", "voice", { modelId: "", serviceId: "flow" }],
    ["no model", "chat", { modelId: "", serviceId: ID }],
    ["no voice", "voice", { modelId: "m", serviceId: ID }],
  ] as const)("refuses %s", (_name, work, choice) => {
    expect(chooseService(saved, [], work, choice)).toMatchObject({ ok: false });
  });

  it("drops the choice of a service that is deleted", () => {
    expect(toView(storeOf(removeService(chosen, ID)), []).choices.picture.serviceId).toBe("flow");
  });

  it("drops the choice of a service that becomes another type", () => {
    const changed = storeOf(edit({ secret: "key", type: "openai" }));
    expect(storeOf(saveService(chosen, { ...input, id: ID, type: "openai" }, ID)).choices).toEqual(
      expect.objectContaining({ picture: undefined }),
    );
    expect(changed.services).toHaveLength(1);
  });

  it("changes nothing that could not be saved, and takes changes one after another", async () => {
    const write = vi.fn(() => Promise.resolve()).mockRejectedValueOnce(new Error("Disk full"));
    const state = createSavedState(EMPTY_STORE, write);
    const first = state.change((store) => saveService(store, input, ID));
    const second = state.change((store) => saveService(store, input, ID));
    await expect(first).rejects.toThrow("Disk full");
    await second;
    expect(state.read().services).toHaveLength(1);
  });
});

describe("an installed plugin", () => {
  const plugin = {
    id: "one",
    makes: ["picture" as const],
    name: "One",
    settings: [],
    version: "1",
  };
  const withPlugin = storeOf(
    chooseService(saved, [plugin], "picture", { modelId: "x", serviceId: "plugin:one" }),
  );

  it("is chosen without a model", () => {
    expect(withPlugin.choices.picture).toEqual({ modelId: "", serviceId: "plugin:one" });
  });

  it("cannot be chosen for what it does not make", () => {
    const choice = { modelId: "", serviceId: "plugin:one" };
    expect(chooseService(saved, [plugin], "chat", choice)).toMatchObject({ ok: false });
    expect(chooseService(saved, [plugin], "voice", choice)).toMatchObject({ ok: false });
  });

  it("loses the choice when it is removed, or no longer makes it", () => {
    expect(storeOf(dropPlugin(withPlugin, "one")).choices.picture).toBeUndefined();
    expect(storeOf(dropPlugin(withPlugin, "one", ["chat"])).choices.picture).toBeUndefined();
  });

  it("changes nothing when its choice stays", () => {
    expect(storeOf(dropPlugin(withPlugin, "one", ["picture"]))).toBe(withPlugin);
    expect(storeOf(dropPlugin(saved, "one"))).toBe(saved);
  });
});

describe("the voice that was saved before", () => {
  const voice: VoiceSettings = { modelId: "m", secret: "k", service: "google", voice: "Kore" };
  const createStores = (write = () => Promise.resolve()) => ({
    current: {
      exists: () => Promise.resolve(false),
      read: () => Promise.resolve(undefined),
      backUp: () => Promise.resolve(),
      write: vi.fn(write),
    },
    old: { read: () => Promise.resolve(voice), remove: vi.fn(() => Promise.resolve()) },
  });

  it("becomes a service with the voice choice, and then the old file goes", async () => {
    const stores = createStores();
    const store = await loadServices(stores, ID);
    expect(store.services).toMatchObject([{ name: "Google AI Studio", type: "google" }]);
    expect(chosenVoice(store)).toEqual({ ok: true, settings: voice });
    expect(stores.current.write).toHaveBeenCalledWith(store);
    expect(stores.old.remove).toHaveBeenCalledTimes(1);
  });

  it("stays in its file when the new one cannot be written", async () => {
    const stores = createStores(() => Promise.reject(new Error("No keyring")));
    expect((await loadServices(stores, ID)).services).toHaveLength(1);
    expect(stores.old.remove).not.toHaveBeenCalled();
  });
});

describe("a saved file that cannot be read", () => {
  const createStores = (read: ServiceStore | undefined, backUp = () => Promise.resolve()) => ({
    current: {
      exists: () => Promise.resolve(true),
      read: () => Promise.resolve(read),
      backUp: vi.fn(backUp),
      write: () => Promise.resolve(),
    },
    old: { read: () => Promise.resolve(undefined), remove: () => Promise.resolve() },
  });

  it("is copied, so that the next save does not destroy it", async () => {
    const stores = createStores(undefined);
    expect(await loadServices(stores, ID)).toEqual(EMPTY_STORE);
    expect(stores.current.backUp).toHaveBeenCalledTimes(1);
  });

  it("does not stop the start when it cannot be copied", async () => {
    const stores = createStores(undefined, () => Promise.reject(new Error("Locked")));
    expect(await loadServices(stores, ID)).toEqual(EMPTY_STORE);
  });

  it("is not copied when it can be read", async () => {
    const stores = createStores(saved);
    expect(await loadServices(stores, ID)).toBe(saved);
    expect(stores.current.backUp).not.toHaveBeenCalled();
  });
});
