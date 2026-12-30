import { z } from "zod";
import { baseUrlSchema } from "@packages/services/fields";
import { createEncryptedStore } from "../encrypted-store";
import { TABGATE_FILE } from "./tabgate-file";

const tabgateSettingsSchema = z.object({
  address: baseUrlSchema,
  // eslint-disable-next-line @typescript-eslint/naming-convention -- the name in the saved file
  app_id: z.string().min(1),
  chatModel: z.string().min(1),
  key: z.string().min(1),
  pictureModel: z.string().min(1),
});
export type TabgateSettings = z.infer<typeof tabgateSettingsSchema>;

export interface TabgateStore {
  read: () => Promise<TabgateSettings | undefined>;
  remove: () => Promise<void>;
  write: (settings: TabgateSettings) => Promise<void>;
}

/** The connection with its key, which only this user account can decrypt. */
export const createTabgateStore = (): TabgateStore =>
  createEncryptedStore(TABGATE_FILE, tabgateSettingsSchema);
