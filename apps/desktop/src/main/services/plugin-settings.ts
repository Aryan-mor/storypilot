import { z } from "zod";
import {
  MAX_SETTING_LENGTH,
  PLUGIN_FIELD_TYPES,
  type PluginField,
  type PluginInfo,
} from "@packages/services/service-types";
import type { PluginForm, PluginFormInput } from "../../shared/services";
import type { Changed } from "./saved-state";

const savedValueSchema = z.object({ type: z.enum(PLUGIN_FIELD_TYPES), value: z.string() });
type SavedValue = z.infer<typeof savedValueSchema>;

/** For each plugin id, the values by key. Secrets are in it, so it never reaches the UI. */
export const pluginSettingsSchema = z.record(z.string(), z.record(z.string(), savedValueSchema));
export type PluginSettings = z.infer<typeof pluginSettingsSchema>;

type Plugin = Pick<PluginInfo, "id" | "settings">;

/** An id or a key can also be the name of something that every object has. */
const own = <Value>(record: Record<string, Value> | undefined, key: string): Value | undefined =>
  record && Object.hasOwn(record, key) ? record[key] : undefined;

/**
 * The saved value, if it still fits the field. A new version of a plugin that turns a secret into a
 * text must not show it.
 */
const savedFor = (
  store: PluginSettings,
  pluginId: string,
  { key, type }: PluginField,
): string | undefined => {
  const saved = own(own(store, pluginId), key);
  return saved?.type === type ? saved.value : undefined;
};

/** What the field holds: an unset choice is its first option. */
const valueOfField = (
  store: PluginSettings,
  pluginId: string,
  field: PluginField,
): string | undefined => {
  const saved = savedFor(store, pluginId, field);
  if (field.type !== "choice") {
    return saved;
  }
  return saved !== undefined && field.options.includes(saved) ? saved : field.options[0];
};

/** What the script of a plugin gets. A field without a value is left out. */
export const settingValues = (
  store: PluginSettings,
  { id, settings }: Plugin,
): Record<string, string> =>
  Object.fromEntries(
    settings.flatMap((field) => {
      const value = valueOfField(store, id, field);
      return value === undefined ? [] : [[field.key, value]];
    }),
  );

/** What the form shows. Of a secret it says only whether one is saved. */
export const toForm = (store: PluginSettings, { id, settings }: Plugin): PluginForm => {
  const shown = settings.filter(({ type }) => type !== "secret");
  return {
    savedSecrets: settings
      .filter((field) => field.type === "secret" && savedFor(store, id, field) !== undefined)
      .map(({ key }) => key),
    values: settingValues(store, { id, settings: shown }),
  };
};

const problemWith = (field: PluginField, value: string): string | undefined => {
  if (value.length > MAX_SETTING_LENGTH) {
    return `${field.label} is too long`;
  }
  if (/\p{Cc}/u.test(value)) {
    return `${field.label} must be on one line`;
  }
  return field.type === "choice" && !field.options.includes(value)
    ? `Choose one of the options of ${field.label}`
    : undefined;
};

/**
 * `null` removes a value, and so does an empty text. An empty secret keeps the saved one, because the
 * form never holds it. A field that is not in the input stays as it is.
 */
const nextValue = (
  field: PluginField,
  saved: SavedValue | undefined,
  input: null | string | undefined,
): SavedValue | undefined => {
  const value = input?.trim();
  if (input === undefined || (field.type === "secret" && value === "")) {
    return saved;
  }
  return value ? { type: field.type, value } : undefined;
};

export const saveSettings = (
  store: PluginSettings,
  { id, settings }: Plugin,
  input: PluginFormInput,
): Changed<PluginSettings> => {
  const next: [string, SavedValue][] = [];
  for (const field of settings) {
    const saved = own(own(store, id), field.key);
    const value = nextValue(field, saved, own(input, field.key));
    // Only what is new is checked: a kept option that a new version dropped must not stop a save.
    const problem = value && value !== saved && problemWith(field, value.value);
    if (problem) {
      return { ok: false, problem };
    }
    if (value) {
      next.push([field.key, value]);
    }
  }
  return { ok: true, store: { ...store, [id]: Object.fromEntries(next) } };
};

/** Returns the same store when the plugin saved nothing. */
export const dropSettings = (store: PluginSettings, id: string): Changed<PluginSettings> => ({
  ok: true,
  store: Object.hasOwn(store, id)
    ? Object.fromEntries(Object.entries(store).filter(([other]) => other !== id))
    : store,
});
