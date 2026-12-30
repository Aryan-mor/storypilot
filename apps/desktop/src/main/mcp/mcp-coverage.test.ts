import { describe, expect, it } from "vitest";
import { COMMAND_LIST } from "@packages/core/commands";
import { APP_TOOLS } from "@packages/mcp/app-tools";

/** Every channel of the UI, by the name of its constant, with the tools that do the same. */
const TOOLS_OF: Record<string, readonly string[]> = {
  APPROVE_PICTURE_CHANNEL: ["storyboard_approvePictures"],
  APPROVE_PLACE_CHANNEL: ["places_approvePicture"],
  APPROVE_RECORDING_CHANNEL: ["voice_approve"],
  APPROVE_SCRIPT_CHANNEL: ["scripts_approve"],
  APPROVE_SHEET_CHANNEL: ["characters_approveSheet", "looks_approveSheet"],
  APPROVE_VERSION_CHANNEL: ["scripts_approveVersion"],
  CHANGE_SCRIPT_CHANNEL: ["scripts_change"],
  CHOOSE_CHANNELS_CHANNEL: ["publish_chooseChannels"],
  CHOOSE_FACE_PHOTO_CHANNEL: ["characters_chooseFacePhoto"],
  CHOOSE_LOOK_REFERENCE_CHANNEL: ["looks_chooseReference"],
  CHOOSE_OUTFIT_CHANNEL: ["worlds_chooseOutfit"],
  CHOOSE_PICTURE_CHANNEL: ["storyboard_choosePicture"],
  CHOOSE_PLACE_CHANNEL: ["places_choosePicture"],
  CHOOSE_SHEET_CHANNEL: ["characters_chooseSheet", "looks_chooseSheet"],
  CLEAR_QUEUE_CHANNEL: ["pictures_clearQueue"],
  DRAW_OUTFIT_CHANNEL: ["worlds_drawOutfit"],
  DRAW_PICTURES_CHANNEL: ["storyboard_draw"],
  MAKE_VIDEO_CHANNEL: ["video_make"],
  OPEN_PICTURE_CHANNEL: ["pictures_view"],
  READ_CHAT_CHANNEL: ["writing_status"],
  READ_PICTURE_CHANNEL: ["pictures_status"],
  READ_POSTIZ_CHANNEL: ["publish_getChannels"],
  READ_PROJECT_CHANNELS_CHANNEL: ["publish_getChannels"],
  READ_PUBLISH_CHANNEL: ["publish_get", "publish_status"],
  READ_QUEUE_CHANNEL: ["pictures_status"],
  READ_RECORDER_CHANNEL: ["voice_status"],
  READ_SCHEDULE_CHANNEL: ["publish_getSchedule"],
  READ_VIDEO_CHANNEL: ["video_status"],
  RECORD_VOICE_CHANNEL: ["voice_record"],
  REFRESH_POSTS_CHANNEL: ["publish_refresh"],
  REWRITE_VERSION_CHANNEL: ["scripts_rewriteVersion"],
  SCHEDULE_POSTS_CHANNEL: ["publish_schedule"],
  START_PLACE_CHANNEL: ["places_drawPicture"],
  START_SCRIPT_CHANNEL: ["scripts_write"],
  START_SHEET_CHANNEL: ["characters_drawSheet", "looks_drawSheet"],
  STOP_CHAT_CHANNEL: ["writing_stop"],
  STOP_PICTURE_CHANNEL: ["pictures_stop"],
  STOP_PUBLISH_CHANNEL: ["publish_stop"],
  STOP_QUEUE_CHANNEL: ["pictures_stop"],
  STOP_RECORDER_CHANNEL: ["voice_stop"],
  STOP_VIDEO_CHANNEL: ["video_stop"],
  TAKE_BACK_POST_CHANNEL: ["publish_takeBack"],
  TAKE_PLACE_CHANNEL: ["storyboard_takePlace"],
  TAKE_SHEET_CHANNEL: ["storyboard_takeSheet"],
  WRITE_TEXT_CHANNEL: ["publish_writeText"],
};

/** What deliberately has no tool, by the reason. */
const NOT_FOR_AGENTS: Record<string, readonly string[]> = {
  "Not an action: the main process reports something, or commands go through it": [
    "CHAT_STATE_CHANNEL",
    "DATA_CHANGED_CHANNEL",
    "EXTENSION_STATUS_CHANNEL",
    "LOCAL_API_STATE_CHANNEL",
    "PICTURE_STATE_CHANNEL",
    "PUBLISH_STATE_CHANNEL",
    "QUEUE_STATE_CHANNEL",
    "RECORDER_STATE_CHANNEL",
    "RUN_COMMAND_CHANNEL",
    "TABGATE_STATE_CHANNEL",
    "VIDEO_STATE_CHANNEL",
  ],
  "Sign-ins, keys, plugins and connections are the user's": [
    "CANCEL_TABGATE_CONNECT_CHANNEL",
    "CHOOSE_SERVICE_CHANNEL",
    "CONNECT_TABGATE_CHANNEL",
    "DISCONNECT_TABGATE_CHANNEL",
    "READ_TABGATE_CHANNEL",
    "SAVE_TABGATE_CHANNEL",
    "CONNECT_POSTIZ_CHANNEL",
    "COPY_LOCAL_API_SETUP_CHANNEL",
    "COPY_MCP_SETUP_CHANNEL",
    "DISCONNECT_POSTIZ_CHANNEL",
    "INSTALL_PLUGIN_CHANNEL",
    "READ_ACCOUNTS_CHANNEL",
    "READ_EXTENSION_CHANNEL",
    "READ_LOCAL_API_CHANNEL",
    "READ_MCP_CHANNEL",
    "READ_PLUGIN_FORM_CHANNEL",
    "READ_SERVICES_CHANNEL",
    "REMOVE_PLUGIN_CHANNEL",
    "REMOVE_SERVICE_CHANNEL",
    "RENEW_LOCAL_API_KEY_CHANNEL",
    "RENEW_MCP_TOKEN_CHANNEL",
    "SAVE_ACCOUNTS_CHANNEL",
    "SAVE_PLUGIN_FORM_CHANNEL",
    "SAVE_SERVICE_CHANNEL",
    "START_PAIRING_CHANNEL",
    "STOP_LOCAL_API_CHANNEL",
    "TURN_LOCAL_API_OFF_CHANNEL",
    "TURN_LOCAL_API_ON_CHANNEL",
    "TURN_MCP_OFF_CHANNEL",
    "TURN_MCP_ON_CHANNEL",
    "UNPAIR_EXTENSION_CHANNEL",
  ],
  "A warning of Flow or Gemini is lifted only by the person who looked at it": [
    "CLEAR_CHAT_CHANNEL",
    "CLEAR_PICTURE_CHANNEL",
    "UNLOCK_SITE_CHANNEL",
  ],
  "Plays, shows or opens something for the person at the screen": [
    "OPEN_POST_CHANNEL",
    "OPEN_POSTIZ_CHANNEL",
    "OPEN_RECORDING_CHANNEL",
    "OPEN_REPOSITORY_CHANNEL",
    "OPEN_TABGATE_CHANNEL",
    "OPEN_VIDEO_CHANNEL",
    "SHOW_VIDEO_CHANNEL",
    "SPEAK_SAMPLE_CHANNEL",
  ],
  "Only a person can say that a failed post is not online": ["FORGET_POST_CHANNEL"],
  "Settings of the app, and the trial picture under Connections": [
    "READ_VERSION_CHANNEL",
    "SET_THEME_CHANNEL",
    "START_PICTURE_CHANNEL",
    "TAKE_TABGATE_NOTICE_CHANNEL",
  ],
};

const modules = import.meta.glob<Record<string, unknown>>("../../shared/*.ts", { eager: true });

const channels = Object.values(modules)
  .flatMap((module) => Object.keys(module))
  .filter((name) => name.endsWith("_CHANNEL"));

const toolNames = new Set([
  ...APP_TOOLS.map(({ name }) => name),
  ...COMMAND_LIST.map(({ name }) => name.replaceAll(".", "_")),
]);

describe("what the app can do", () => {
  it("has an MCP tool, or a reason to have none", () => {
    const listed = [...Object.keys(TOOLS_OF), ...Object.values(NOT_FOR_AGENTS).flat()];
    // A new channel needs its tool in TOOLS_OF, or a place in NOT_FOR_AGENTS.
    expect(listed.toSorted()).toEqual(channels.toSorted());
  });

  it("names only tools that exist", () => {
    const missing = Object.values(TOOLS_OF)
      .flat()
      .filter((name) => !toolNames.has(name));
    expect(missing).toEqual([]);
  });
});
