import { ipcMain } from "electron";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { attempt } from "@packages/core/problem";
import { WORKS } from "@packages/services/service-types";
import { choiceSchema, type ServiceStore } from "@packages/services/settings";
import {
  CHOOSE_SERVICE_CHANNEL,
  READ_SERVICES_CHANNEL,
  REMOVE_SERVICE_CHANNEL,
  SAVE_SERVICE_CHANNEL,
} from "../../shared/service-channels";
import { serviceInputSchema, type ServicesResult } from "../../shared/services";
import type { PluginFolder } from "./plugin-folder";
import { chooseService, removeService, saveService, toView, type Change } from "./service-settings";
import type { ServiceState } from "./service-state";

export const registerServiceHandlers = (
  { change, read }: ServiceState,
  plugins: PluginFolder,
): void => {
  const apply = (compute: (store: ServiceStore) => Change): Promise<ServicesResult> =>
    attempt(async () => {
      const result = await change(compute);
      return result.ok ? { ok: true as const, ...toView(result.store, plugins.read()) } : result;
    });

  ipcMain.handle(READ_SERVICES_CHANNEL, () => toView(read(), plugins.read()));
  ipcMain.handle(SAVE_SERVICE_CHANNEL, (_event, input: unknown) =>
    apply((store) => saveService(store, serviceInputSchema.parse(input), randomUUID())),
  );
  ipcMain.handle(REMOVE_SERVICE_CHANNEL, (_event, id: unknown) =>
    apply((store) => removeService(store, z.string().parse(id))),
  );
  ipcMain.handle(CHOOSE_SERVICE_CHANNEL, (_event, work: unknown, choice: unknown) =>
    apply((store) =>
      chooseService(
        store,
        plugins.read(),
        z.enum(WORKS).parse(work),
        choiceSchema.optional().parse(choice),
      ),
    ),
  );
};
