import type { DATA_CHANGED_CHANNEL } from "./commands";
import type { ExtensionStatus } from "./extension";
import type { EXTENSION_STATUS_CHANNEL } from "./extension-channels";
import type { PICTURE_STATE_CHANNEL } from "./picture-channels";
import type { PictureState } from "./pictures";

/** What the main process sends to every window without being asked, by channel. */
export interface Broadcasts {
  [DATA_CHANGED_CHANNEL]: undefined;
  [EXTENSION_STATUS_CHANNEL]: ExtensionStatus;
  [PICTURE_STATE_CHANNEL]: PictureState;
}
