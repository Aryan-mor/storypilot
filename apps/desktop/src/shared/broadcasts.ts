import type { ChatState } from "./chat";
import type { CHAT_STATE_CHANNEL } from "./chat-channels";
import type { DATA_CHANGED_CHANNEL } from "./commands";
import type { ExtensionStatus } from "./extension";
import type { EXTENSION_STATUS_CHANNEL } from "./extension-channels";
import type { LocalApiState } from "./local-api";
import type { LOCAL_API_STATE_CHANNEL } from "./local-api-channels";
import type { PICTURE_STATE_CHANNEL } from "./picture-channels";
import type { PictureState } from "./pictures";
import type { PublishJob } from "./publish";
import type { PUBLISH_STATE_CHANNEL } from "./publish-channels";
import type { QueueState } from "./storyboard";
import type { QUEUE_STATE_CHANNEL } from "./storyboard-channels";
import type { TabgateState } from "./tabgate";
import type { TABGATE_STATE_CHANNEL } from "./tabgate-channels";
import type { VideoJob } from "./video";
import type { VIDEO_STATE_CHANNEL } from "./video-channels";
import type { RecorderState } from "./voice";
import type { RECORDER_STATE_CHANNEL } from "./voice-channels";

/** What the main process sends to every window without being asked, by channel. */
export interface Broadcasts {
  [CHAT_STATE_CHANNEL]: ChatState;
  [DATA_CHANGED_CHANNEL]: undefined;
  [EXTENSION_STATUS_CHANNEL]: ExtensionStatus;
  [LOCAL_API_STATE_CHANNEL]: LocalApiState;
  [PICTURE_STATE_CHANNEL]: PictureState;
  [PUBLISH_STATE_CHANNEL]: PublishJob;
  [QUEUE_STATE_CHANNEL]: QueueState;
  [RECORDER_STATE_CHANNEL]: RecorderState;
  [TABGATE_STATE_CHANNEL]: TabgateState;
  [VIDEO_STATE_CHANNEL]: VideoJob;
}
