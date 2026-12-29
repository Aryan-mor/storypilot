import { describe, expect, it } from "vitest";
import type { PluginField } from "@packages/services/service-types";
import type { PluginFormInput } from "../../shared/services";
import {
  dropSettings,
  saveSettings,
  settingValues,
  toForm,
  type PluginSettings,
} from "./plugin-settings";

const KEY: PluginField = { key: "apiKey", label: "API key", type: "secret" };
const ADDRESS: PluginField = { key: "address", label: "Address", type: "text" };
const STYLE: PluginField = {
  key: "style",
  label: "Style",
  options: ["Photo", "Drawing"],
  type: "choice",
};
const PLUGIN = { id: "one", settings: [KEY, ADDRESS, STYLE] };

const saved = (input: PluginFormInput, store: PluginSettings = {}): PluginSettings => {
  const result = saveSettings(store, PLUGIN, input);
  if (!result.ok) {
    throw new Error(result.problem);
  }
  return result.store;
};

const FILLED = saved({ address: " local ", apiKey: "secret-1", style: "Drawing" });

describe("the settings of a plugin", () => {
  it("give the script what was saved, and the first option of an unset choice", () => {
    expect(settingValues({}, PLUGIN)).toEqual({ style: "Photo" });
    expect(settingValues(FILLED, PLUGIN)).toEqual({
      address: "local",
      apiKey: "secret-1",
      style: "Drawing",
    });
  });

  it("never show a secret in the form", () => {
    const form = toForm(FILLED, PLUGIN);
    expect(form).toEqual({
      savedSecrets: ["apiKey"],
      values: { address: "local", style: "Drawing" },
    });
  });

  it("keep a secret when it is left empty, and remove it on request", () => {
    const kept = saved({ address: "", apiKey: "" }, FILLED);
    expect(settingValues(kept, PLUGIN)).toEqual({ apiKey: "secret-1", style: "Drawing" });
    const removed = saved({ apiKey: null }, kept);
    expect(settingValues(removed, PLUGIN)).toEqual({ style: "Drawing" });
  });

  it("do not give a secret to a new version that calls it a text", () => {
    const changed = { id: "one", settings: [{ ...KEY, type: "text" as const }] };
    expect(toForm(FILLED, changed)).toEqual({ savedSecrets: [], values: {} });
    expect(settingValues(FILLED, changed)).toEqual({});
  });

  it.each([
    ["another option", { style: "Film" }, "Choose one"],
    ["two lines", { address: "a\nb" }, "one line"],
    ["a very long text", { address: "a".repeat(1001) }, "too long"],
  ])("are not saved with %s", (_name, input, problem) => {
    const result = saveSettings({}, PLUGIN, input);
    expect(result).toEqual({ ok: false, problem: expect.stringContaining(problem) as string });
  });

  it("can still be changed when a new version drops the saved option", () => {
    const changed = { id: "one", settings: [KEY, { ...STYLE, options: ["Photo", "Film"] }] };
    const result = saveSettings(FILLED, changed, { apiKey: null });
    expect(result).toMatchObject({ ok: true });
    expect(result.ok && settingValues(result.store, changed)).toEqual({ style: "Photo" });
  });

  it("ignore what the plugin does not ask for", () => {
    expect(settingValues(saved({ other: "x" }), PLUGIN)).toEqual({ style: "Photo" });
  });

  it("are deleted with the plugin, and only those", () => {
    const store = { ...FILLED, two: {} };
    expect(dropSettings(store, "one")).toEqual({ ok: true, store: { two: {} } });
    expect(dropSettings(store, "constructor")).toEqual({ ok: true, store });
    expect(settingValues({}, { id: "constructor", settings: [ADDRESS] })).toEqual({});
  });
});
