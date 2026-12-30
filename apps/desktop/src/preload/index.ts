import { contextBridge, ipcRenderer } from "electron";
import { OPEN_REPOSITORY_CHANNEL, READ_VERSION_CHANNEL } from "../shared/about";
import { READ_ACCOUNTS_CHANNEL, SAVE_ACCOUNTS_CHANNEL } from "../shared/account-channels";
import type { Broadcasts } from "../shared/broadcasts";
import {
  APPROVE_SHEET_CHANNEL,
  CHOOSE_FACE_PHOTO_CHANNEL,
  CHOOSE_LOOK_REFERENCE_CHANNEL,
  CHOOSE_SHEET_CHANNEL,
  START_SHEET_CHANNEL,
} from "../shared/character-channels";
import {
  CHAT_STATE_CHANNEL,
  CLEAR_CHAT_CHANNEL,
  READ_CHAT_CHANNEL,
  STOP_CHAT_CHANNEL,
} from "../shared/chat-channels";
import { DATA_CHANGED_CHANNEL, RUN_COMMAND_CHANNEL } from "../shared/commands";
import {
  EXTENSION_STATUS_CHANNEL,
  READ_EXTENSION_CHANNEL,
  START_PAIRING_CHANNEL,
  UNPAIR_EXTENSION_CHANNEL,
} from "../shared/extension-channels";
import {
  COPY_LOCAL_API_SETUP_CHANNEL,
  LOCAL_API_STATE_CHANNEL,
  READ_LOCAL_API_CHANNEL,
  RENEW_LOCAL_API_KEY_CHANNEL,
  STOP_LOCAL_API_CHANNEL,
  TURN_LOCAL_API_OFF_CHANNEL,
  TURN_LOCAL_API_ON_CHANNEL,
  UNLOCK_SITE_CHANNEL,
} from "../shared/local-api-channels";
import {
  COPY_MCP_SETUP_CHANNEL,
  READ_MCP_CHANNEL,
  RENEW_MCP_TOKEN_CHANNEL,
  TURN_MCP_OFF_CHANNEL,
  TURN_MCP_ON_CHANNEL,
} from "../shared/mcp-channels";
import {
  CLEAR_PICTURE_CHANNEL,
  OPEN_PICTURE_CHANNEL,
  PICTURE_STATE_CHANNEL,
  READ_PICTURE_CHANNEL,
  START_PICTURE_CHANNEL,
  STOP_PICTURE_CHANNEL,
} from "../shared/picture-channels";
import {
  APPROVE_PLACE_CHANNEL,
  CHOOSE_PLACE_CHANNEL,
  START_PLACE_CHANNEL,
} from "../shared/place-channels";
import {
  CHOOSE_CHANNELS_CHANNEL,
  CONNECT_POSTIZ_CHANNEL,
  DISCONNECT_POSTIZ_CHANNEL,
  FORGET_POST_CHANNEL,
  OPEN_POST_CHANNEL,
  OPEN_POSTIZ_CHANNEL,
  PUBLISH_STATE_CHANNEL,
  READ_POSTIZ_CHANNEL,
  READ_PROJECT_CHANNELS_CHANNEL,
  READ_PUBLISH_CHANNEL,
  READ_SCHEDULE_CHANNEL,
  REFRESH_POSTS_CHANNEL,
  SCHEDULE_POSTS_CHANNEL,
  STOP_PUBLISH_CHANNEL,
  TAKE_BACK_POST_CHANNEL,
  WRITE_TEXT_CHANNEL,
} from "../shared/publish-channels";
import {
  APPROVE_SCRIPT_CHANNEL,
  APPROVE_VERSION_CHANNEL,
  CHANGE_SCRIPT_CHANNEL,
  REWRITE_VERSION_CHANNEL,
  START_SCRIPT_CHANNEL,
} from "../shared/script-channels";
import {
  CHOOSE_SERVICE_CHANNEL,
  INSTALL_PLUGIN_CHANNEL,
  READ_PLUGIN_FORM_CHANNEL,
  READ_SERVICES_CHANNEL,
  REMOVE_PLUGIN_CHANNEL,
  REMOVE_SERVICE_CHANNEL,
  SAVE_PLUGIN_FORM_CHANNEL,
  SAVE_SERVICE_CHANNEL,
} from "../shared/service-channels";
import {
  APPROVE_PICTURE_CHANNEL,
  CHOOSE_PICTURE_CHANNEL,
  CLEAR_QUEUE_CHANNEL,
  DRAW_PICTURES_CHANNEL,
  QUEUE_STATE_CHANNEL,
  READ_QUEUE_CHANNEL,
  STOP_QUEUE_CHANNEL,
  TAKE_PLACE_CHANNEL,
  TAKE_SHEET_CHANNEL,
} from "../shared/storyboard-channels";
import {
  CANCEL_TABGATE_CONNECT_CHANNEL,
  CONNECT_TABGATE_CHANNEL,
  DISCONNECT_TABGATE_CHANNEL,
  OPEN_TABGATE_CHANNEL,
  READ_TABGATE_CHANNEL,
  SAVE_TABGATE_CHANNEL,
  TABGATE_STATE_CHANNEL,
  TAKE_TABGATE_NOTICE_CHANNEL,
} from "../shared/tabgate-channels";
import {
  MAKE_VIDEO_CHANNEL,
  OPEN_VIDEO_CHANNEL,
  READ_VIDEO_CHANNEL,
  SHOW_VIDEO_CHANNEL,
  STOP_VIDEO_CHANNEL,
  VIDEO_STATE_CHANNEL,
} from "../shared/video-channels";
import {
  APPROVE_RECORDING_CHANNEL,
  OPEN_RECORDING_CHANNEL,
  READ_RECORDER_CHANNEL,
  RECORD_VOICE_CHANNEL,
  RECORDER_STATE_CHANNEL,
  SPEAK_SAMPLE_CHANNEL,
  STOP_RECORDER_CHANNEL,
} from "../shared/voice-channels";
import { SET_THEME_CHANNEL, type WindowApi } from "../shared/window-api";
import { CHOOSE_OUTFIT_CHANNEL, DRAW_OUTFIT_CHANNEL } from "../shared/world-channels";

/** Returns a function that stops listening. */
const listen = <Channel extends keyof Broadcasts>(
  channel: Channel,
  onMessage: (value: Broadcasts[Channel]) => void,
): (() => void) => {
  const listener = (_event: unknown, value: Broadcasts[Channel]): void => {
    onMessage(value);
  };
  ipcRenderer.on(channel, listener);
  return () => {
    ipcRenderer.off(channel, listener);
  };
};

const api: WindowApi = {
  about: {
    openRepository: () => ipcRenderer.invoke(OPEN_REPOSITORY_CHANNEL),
    readVersion: () => ipcRenderer.invoke(READ_VERSION_CHANNEL),
  },
  accounts: {
    read: () => ipcRenderer.invoke(READ_ACCOUNTS_CHANNEL),
    save: (accounts) => ipcRenderer.invoke(SAVE_ACCOUNTS_CHANNEL, accounts),
  },
  characters: {
    approveSheet: (input) => ipcRenderer.invoke(APPROVE_SHEET_CHANNEL, input),
    chooseFacePhoto: (input) => ipcRenderer.invoke(CHOOSE_FACE_PHOTO_CHANNEL, input),
    chooseLookReference: (input) => ipcRenderer.invoke(CHOOSE_LOOK_REFERENCE_CHANNEL, input),
    chooseSheet: (input) => ipcRenderer.invoke(CHOOSE_SHEET_CHANNEL, input),
    startSheet: (input) => ipcRenderer.invoke(START_SHEET_CHANNEL, input),
  },
  chat: {
    clear: () => ipcRenderer.invoke(CLEAR_CHAT_CHANNEL),
    onState: (onChange) => listen(CHAT_STATE_CHANNEL, onChange),
    read: () => ipcRenderer.invoke(READ_CHAT_CHANNEL),
    stop: () => ipcRenderer.invoke(STOP_CHAT_CHANNEL),
  },
  extension: {
    onStatus: (onChange) => listen(EXTENSION_STATUS_CHANNEL, onChange),
    read: () => ipcRenderer.invoke(READ_EXTENSION_CHANNEL),
    startPairing: () => ipcRenderer.invoke(START_PAIRING_CHANNEL),
    unpair: () => ipcRenderer.invoke(UNPAIR_EXTENSION_CHANNEL),
  },
  localApi: {
    copySetup: () => ipcRenderer.invoke(COPY_LOCAL_API_SETUP_CHANNEL),
    onState: (onChange) => listen(LOCAL_API_STATE_CHANNEL, onChange),
    read: () => ipcRenderer.invoke(READ_LOCAL_API_CHANNEL),
    renewKey: () => ipcRenderer.invoke(RENEW_LOCAL_API_KEY_CHANNEL),
    stop: () => ipcRenderer.invoke(STOP_LOCAL_API_CHANNEL),
    turnOff: () => ipcRenderer.invoke(TURN_LOCAL_API_OFF_CHANNEL),
    turnOn: () => ipcRenderer.invoke(TURN_LOCAL_API_ON_CHANNEL),
    unlockSite: (site) => ipcRenderer.invoke(UNLOCK_SITE_CHANNEL, site),
  },
  mcp: {
    copySetup: (kind) => ipcRenderer.invoke(COPY_MCP_SETUP_CHANNEL, kind),
    read: () => ipcRenderer.invoke(READ_MCP_CHANNEL),
    renewToken: () => ipcRenderer.invoke(RENEW_MCP_TOKEN_CHANNEL),
    turnOff: () => ipcRenderer.invoke(TURN_MCP_OFF_CHANNEL),
    turnOn: () => ipcRenderer.invoke(TURN_MCP_ON_CHANNEL),
  },
  onDataChanged: (onChange) => listen(DATA_CHANGED_CHANNEL, onChange),
  pictures: {
    clear: () => ipcRenderer.invoke(CLEAR_PICTURE_CHANNEL),
    onState: (onChange) => listen(PICTURE_STATE_CHANNEL, onChange),
    open: (name) => ipcRenderer.invoke(OPEN_PICTURE_CHANNEL, name),
    read: () => ipcRenderer.invoke(READ_PICTURE_CHANNEL),
    start: (input) => ipcRenderer.invoke(START_PICTURE_CHANNEL, input),
    stop: () => ipcRenderer.invoke(STOP_PICTURE_CHANNEL),
  },
  places: {
    approvePicture: (input) => ipcRenderer.invoke(APPROVE_PLACE_CHANNEL, input),
    choosePicture: (input) => ipcRenderer.invoke(CHOOSE_PLACE_CHANNEL, input),
    startPicture: (input) => ipcRenderer.invoke(START_PLACE_CHANNEL, input),
  },
  platform: process.platform,
  publish: {
    chooseChannels: (input) => ipcRenderer.invoke(CHOOSE_CHANNELS_CHANNEL, input),
    connect: (input) => ipcRenderer.invoke(CONNECT_POSTIZ_CHANNEL, input),
    disconnect: (isForced) => ipcRenderer.invoke(DISCONNECT_POSTIZ_CHANNEL, isForced),
    forget: (key) => ipcRenderer.invoke(FORGET_POST_CHANNEL, key),
    onState: (onChange) => listen(PUBLISH_STATE_CHANNEL, onChange),
    openPost: (input) => ipcRenderer.invoke(OPEN_POST_CHANNEL, input),
    openPostiz: () => ipcRenderer.invoke(OPEN_POSTIZ_CHANNEL),
    read: (episodeId) => ipcRenderer.invoke(READ_PUBLISH_CHANNEL, episodeId),
    readPostiz: () => ipcRenderer.invoke(READ_POSTIZ_CHANNEL),
    readProjectChannels: (projectId) =>
      ipcRenderer.invoke(READ_PROJECT_CHANNELS_CHANNEL, projectId),
    readSchedule: () => ipcRenderer.invoke(READ_SCHEDULE_CHANNEL),
    refresh: (episodeId) => ipcRenderer.invoke(REFRESH_POSTS_CHANNEL, episodeId),
    schedule: (input) => ipcRenderer.invoke(SCHEDULE_POSTS_CHANNEL, input),
    stop: () => ipcRenderer.invoke(STOP_PUBLISH_CHANNEL),
    takeBack: (key) => ipcRenderer.invoke(TAKE_BACK_POST_CHANNEL, key),
    writeText: (input) => ipcRenderer.invoke(WRITE_TEXT_CHANNEL, input),
  },
  run: (name, input) => ipcRenderer.invoke(RUN_COMMAND_CHANNEL, name, input),
  scripts: {
    approve: (input) => ipcRenderer.invoke(APPROVE_SCRIPT_CHANNEL, input),
    approveVersion: (input) => ipcRenderer.invoke(APPROVE_VERSION_CHANNEL, input),
    change: (input) => ipcRenderer.invoke(CHANGE_SCRIPT_CHANNEL, input),
    rewriteVersion: (input) => ipcRenderer.invoke(REWRITE_VERSION_CHANNEL, input),
    start: (input) => ipcRenderer.invoke(START_SCRIPT_CHANNEL, input),
  },
  services: {
    choose: (work, choice) => ipcRenderer.invoke(CHOOSE_SERVICE_CHANNEL, work, choice),
    installPlugin: () => ipcRenderer.invoke(INSTALL_PLUGIN_CHANNEL),
    read: () => ipcRenderer.invoke(READ_SERVICES_CHANNEL),
    readPluginForm: (pluginId) => ipcRenderer.invoke(READ_PLUGIN_FORM_CHANNEL, pluginId),
    remove: (id) => ipcRenderer.invoke(REMOVE_SERVICE_CHANNEL, id),
    removePlugin: (id) => ipcRenderer.invoke(REMOVE_PLUGIN_CHANNEL, id),
    save: (input) => ipcRenderer.invoke(SAVE_SERVICE_CHANNEL, input),
    savePluginForm: (pluginId, input) =>
      ipcRenderer.invoke(SAVE_PLUGIN_FORM_CHANNEL, pluginId, input),
  },
  setTheme: async (theme) => {
    await ipcRenderer.invoke(SET_THEME_CHANNEL, theme);
  },
  storyboard: {
    approve: (input) => ipcRenderer.invoke(APPROVE_PICTURE_CHANNEL, input),
    choose: (input) => ipcRenderer.invoke(CHOOSE_PICTURE_CHANNEL, input),
    clear: () => ipcRenderer.invoke(CLEAR_QUEUE_CHANNEL),
    draw: (input) => ipcRenderer.invoke(DRAW_PICTURES_CHANNEL, input),
    onState: (onChange) => listen(QUEUE_STATE_CHANNEL, onChange),
    read: () => ipcRenderer.invoke(READ_QUEUE_CHANNEL),
    stop: () => ipcRenderer.invoke(STOP_QUEUE_CHANNEL),
    takePlace: (input) => ipcRenderer.invoke(TAKE_PLACE_CHANNEL, input),
    takeSheet: (input) => ipcRenderer.invoke(TAKE_SHEET_CHANNEL, input),
  },
  tabgate: {
    cancelConnect: () => ipcRenderer.invoke(CANCEL_TABGATE_CONNECT_CHANNEL),
    connect: () => ipcRenderer.invoke(CONNECT_TABGATE_CHANNEL),
    disconnect: () => ipcRenderer.invoke(DISCONNECT_TABGATE_CHANNEL),
    onState: (onChange) => listen(TABGATE_STATE_CHANNEL, onChange),
    open: (target) => ipcRenderer.invoke(OPEN_TABGATE_CHANNEL, target),
    read: () => ipcRenderer.invoke(READ_TABGATE_CHANNEL),
    save: (input) => ipcRenderer.invoke(SAVE_TABGATE_CHANNEL, input),
    takeNotice: () => ipcRenderer.invoke(TAKE_TABGATE_NOTICE_CHANNEL),
  },
  video: {
    make: (episodeId) => ipcRenderer.invoke(MAKE_VIDEO_CHANNEL, episodeId),
    onState: (onChange) => listen(VIDEO_STATE_CHANNEL, onChange),
    open: (episodeId) => ipcRenderer.invoke(OPEN_VIDEO_CHANNEL, episodeId),
    read: (episodeId) => ipcRenderer.invoke(READ_VIDEO_CHANNEL, episodeId),
    show: (episodeId) => ipcRenderer.invoke(SHOW_VIDEO_CHANNEL, episodeId),
    stop: () => ipcRenderer.invoke(STOP_VIDEO_CHANNEL),
  },
  voice: {
    approve: (input) => ipcRenderer.invoke(APPROVE_RECORDING_CHANNEL, input),
    onState: (onChange) => listen(RECORDER_STATE_CHANNEL, onChange),
    open: (name) => ipcRenderer.invoke(OPEN_RECORDING_CHANNEL, name),
    read: () => ipcRenderer.invoke(READ_RECORDER_CHANNEL),
    record: (input) => ipcRenderer.invoke(RECORD_VOICE_CHANNEL, input),
    speakSample: (input) => ipcRenderer.invoke(SPEAK_SAMPLE_CHANNEL, input),
    stop: () => ipcRenderer.invoke(STOP_RECORDER_CHANNEL),
  },
  worlds: {
    chooseOutfit: (input) => ipcRenderer.invoke(CHOOSE_OUTFIT_CHANNEL, input),
    drawOutfit: (input) => ipcRenderer.invoke(DRAW_OUTFIT_CHANNEL, input),
  },
};

contextBridge.exposeInMainWorld("storypilot", api);
