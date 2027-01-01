import type { AppTool } from "./define-tool";
import { FLOW_VIDEO_TOOLS } from "./flow-video/flow-video-tools";
import { HELP_TOOL } from "./help/help-tool";
import { LOCAL_VIDEO_TOOLS } from "./local-video/local-video-tools";
import { PICTURE_APPROVE_TOOLS } from "./pictures/approve-tools";
import { CHOOSE_TOOLS } from "./pictures/choose-tools";
import { DRAW_TOOLS } from "./pictures/draw-tools";
import { VIEW_TOOL } from "./pictures/view-tool";
import { PUBLISH_TOOLS } from "./publish/publish-tools";
import { RENDER_QUEUE_TOOLS } from "./render-queue/render-queue-tools";
import { SCRIPT_TOOLS } from "./scripts/script-tools";
import { TABGATE_TOOLS } from "./tabgate/tabgate-tools";
import { TAKE_TOOLS } from "./takes/take-tools";
import { VIDEO_TOOLS } from "./video/video-tools";
import { VOICE_TOOLS } from "./voice/voice-tools";

/** The tools beside the commands of the core. */
export const APP_TOOLS: readonly AppTool[] = [
  HELP_TOOL,
  ...DRAW_TOOLS,
  ...CHOOSE_TOOLS,
  ...PICTURE_APPROVE_TOOLS,
  VIEW_TOOL,
  ...SCRIPT_TOOLS,
  ...VOICE_TOOLS,
  ...TAKE_TOOLS,
  ...RENDER_QUEUE_TOOLS,
  ...VIDEO_TOOLS,
  ...FLOW_VIDEO_TOOLS,
  ...PUBLISH_TOOLS,
  ...TABGATE_TOOLS,
  ...LOCAL_VIDEO_TOOLS,
];
