import { STAND_IN_APP_ID, STAND_IN_KEY } from "@packages/services/tabgate/stand-in";
import type { TabgateSettings } from "./tabgate-store";

/** For tests: the saved connection with a stand-in at this address. */
export const standInConnection = (address: string): TabgateSettings => ({
  address,
  // eslint-disable-next-line @typescript-eslint/naming-convention -- the name in the saved file
  app_id: STAND_IN_APP_ID,
  chatModel: "gemini-web",
  key: STAND_IN_KEY,
  pictureModel: "flow-image",
});
