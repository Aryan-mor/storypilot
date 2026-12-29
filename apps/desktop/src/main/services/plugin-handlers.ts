import { BrowserWindow, dialog, ipcMain, type MessageBoxOptions } from "electron";
import { z } from "zod";
import { attempt } from "@packages/core/problem";
import {
  INSTALL_PLUGIN_CHANNEL,
  READ_PLUGIN_FORM_CHANNEL,
  REMOVE_PLUGIN_CHANNEL,
  SAVE_PLUGIN_FORM_CHANNEL,
} from "../../shared/service-channels";
import {
  pluginFormInputSchema,
  type PluginFormInput,
  type PluginFormResult,
  type ServicesResult,
} from "../../shared/services";
import type { Candidate, PluginFolder } from "./plugin-folder";
import { dropSettings, saveSettings, toForm } from "./plugin-settings";
import type { PluginSettingsState } from "./plugin-settings-store";
import { dropPlugin, toView } from "./service-settings";
import type { ServiceState } from "./service-store";

const MADE = { chat: "scripts", picture: "pictures" } as const;

const question = ({ plugin, replaces }: Candidate): MessageBoxOptions => ({
  buttons: ["Cancel", "Install"],
  cancelId: 0,
  defaultId: 0,
  detail: [
    `It makes ${plugin.makes.map((work) => MADE[work]).join(" and ")}.`,
    ...(replaces ? [`It replaces ${replaces}.`] : []),
    "A plugin can do everything you can on this computer. Install only what you trust.",
  ].join("\n\n"),
  message: `Install ${plugin.name} ${plugin.version}?`,
  type: "warning",
});

const NOT_INSTALLED = { ok: false, problem: "This plugin is not installed." } as const;

/** The fields come from the installed plugin, so the UI cannot make up one. */
const registerFormHandlers = (settings: PluginSettingsState, plugins: PluginFolder): void => {
  const find = (id: unknown) => plugins.read().find((plugin) => plugin.id === id);

  const save = async (id: unknown, input: PluginFormInput): Promise<PluginFormResult> => {
    const plugin = find(id);
    if (!plugin) {
      return NOT_INSTALLED;
    }
    const result = await settings.change((store) => saveSettings(store, plugin, input));
    return result.ok ? { ok: true, ...toForm(result.store, plugin) } : result;
  };

  ipcMain.handle(READ_PLUGIN_FORM_CHANNEL, (_event, id: unknown): PluginFormResult => {
    const plugin = find(id);
    return plugin ? { ok: true, ...toForm(settings.read(), plugin) } : NOT_INSTALLED;
  });
  ipcMain.handle(SAVE_PLUGIN_FORM_CHANNEL, (_event, id: unknown, input: unknown) =>
    attempt(() => save(id, pluginFormInputSchema.parse(input))),
  );
};

/** The user picks the folder and agrees here, so the UI never sends a path. */
export const registerPluginHandlers = (
  services: ServiceState,
  settings: PluginSettingsState,
  plugins: PluginFolder,
): void => {
  registerFormHandlers(settings, plugins);

  const view = (): ServicesResult => ({ ok: true, ...toView(services.read(), plugins.read()) });

  const install = async (window: Electron.BrowserWindow): Promise<ServicesResult> => {
    const picked = await dialog.showOpenDialog(window, {
      properties: ["openDirectory"],
      title: "Choose the folder of a plugin",
    });
    const source = picked.filePaths[0];
    if (picked.canceled || !source) {
      return view();
    }
    const candidate = await plugins.inspect(source);
    const { response } = await dialog.showMessageBox(window, question(candidate));
    if (response !== 1) {
      return view();
    }
    const { plugin } = candidate;
    await plugins.install(source, plugin);
    // A new version may no longer do a work that it was chosen for.
    const result = await services.change((store) => dropPlugin(store, plugin.id, plugin.makes));
    return result.ok ? view() : result;
  };

  const remove = async (id: string): Promise<ServicesResult> => {
    if (!plugins.read().some((plugin) => plugin.id === id)) {
      return NOT_INSTALLED;
    }
    const result = await services.change((store) => dropPlugin(store, id));
    if (!result.ok) {
      return result;
    }
    // Before the files, so that a plugin whose secrets could not be deleted stays removable.
    const dropped = await settings.change((store) => dropSettings(store, id));
    if (!dropped.ok) {
      return dropped;
    }
    await plugins.remove(id);
    return view();
  };

  ipcMain.handle(INSTALL_PLUGIN_CHANNEL, (event) =>
    attempt(async () => {
      const window = BrowserWindow.fromWebContents(event.sender);
      return window ? install(window) : view();
    }),
  );
  ipcMain.handle(REMOVE_PLUGIN_CHANNEL, (_event, id: unknown) =>
    attempt(() => remove(z.string().parse(id))),
  );
};
