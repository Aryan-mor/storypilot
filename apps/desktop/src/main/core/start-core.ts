import { app, ipcMain } from "electron";
import path from "node:path";
import { API_PORT } from "@packages/bridge/api/address";
import { openApiLink } from "@packages/bridge/api/api-link";
import { createConversationFile } from "@packages/bridge/api/conversation-file";
import { createFlowProjectFile } from "@packages/bridge/api/flow-project-file";
import { createChromeJobs } from "@packages/bridge/extension-link/chrome-jobs";
import { openExtensionLink } from "@packages/bridge/extension-link/extension-link";
import { pairingSchema } from "@packages/bridge/extension-link/pairing";
import { tokenSchema } from "@packages/bridge/token";
import { createWarningFile } from "@packages/bridge/warnings/warning-file";
import { createWarningLock } from "@packages/bridge/warnings/warning-lock";
import { createChatWriter } from "@packages/core/chat/chat-writer";
import { createGeminiSource } from "@packages/core/chat/gemini-source";
import { runCommand } from "@packages/core/commands";
import type { CoreContext } from "@packages/core/define-command";
import { createFlowSource } from "@packages/core/pictures/flow-source";
import { createPictureMaker } from "@packages/core/pictures/picture-maker";
import { createPublisher } from "@packages/core/publish/publisher";
import { adoptOldPlaces } from "@packages/core/storyboard/adopt-places";
import { createPictureQueue, savedWarning } from "@packages/core/storyboard/picture-queue";
import type { ToolContext } from "@packages/core/tool-command";
import { runTool } from "@packages/core/tools";
import { createVideoMaker } from "@packages/core/video/video-maker";
import { createVoiceRecorder } from "@packages/core/voice/recorder";
import { outfitCopier } from "@packages/core/worlds/outfit-pictures";
import { closeDatabase, openDatabase } from "@packages/db/database";
import { findApprovedCover } from "@packages/db/episode-covers/query";
import { listPosts } from "@packages/db/posts/query";
import { MCP_PORT } from "@packages/mcp/address";
import { openMcpLink } from "@packages/mcp/mcp-link";
import { APP_PORT } from "@packages/protocol/address";
import { DATA_CHANGED_CHANNEL, RUN_COMMAND_CHANNEL } from "../../shared/commands";
import { RUN_TOOL_CHANNEL } from "../../shared/tools";
import { registerAccountHandlers } from "../accounts/account-handlers";
import { readAccounts } from "../accounts/account-store";
import { registerCharacterHandlers } from "../characters/character-handlers";
import { CLOTHES_FILES } from "../characters/clothes-files";
import { registerChatHandlers, showChatState } from "../chat/chat-handlers";
import { createEncryptedStore } from "../encrypted-store";
import { registerEpisodeCoverHandlers } from "../episode-covers/episode-cover-handlers";
import { registerExtensionHandlers, showExtensionStatus } from "../extension/extension-handlers";
import { registerLocalApiHandlers } from "../local-api/local-api-handlers";
import { createSiteUnlock } from "../local-api/unlock-site";
import { registerMcpHandlers } from "../mcp/mcp-handlers";
import { registerPictureHandlers, showPictureState } from "../pictures/picture-handlers";
import { registerPlaceHandlers } from "../places/place-handlers";
import { openPostizLink } from "../publish/postiz-connection";
import { registerPublishHandlers, showPublishState } from "../publish/publish-handlers";
import { registerScriptHandlers } from "../scripts/script-handlers";
import { sendToWindows } from "../send-to-windows";
import { createChosenSources } from "../services/chosen-sources";
import { createPluginFolder } from "../services/plugin-folder";
import { registerPluginHandlers } from "../services/plugin-handlers";
import { openPluginSettings } from "../services/plugin-settings-store";
import { registerServiceHandlers } from "../services/service-handlers";
import { openServiceState } from "../services/service-store";
import { registerStoryboardHandlers, showQueueState } from "../storyboard/storyboard-handlers";
import { registerVideoHandlers, showVideoState } from "../video/video-handlers";
import {
  createChosenSpeaker,
  registerVoiceHandlers,
  showRecorderState,
} from "../voice/voice-handlers";
import { registerOutfitHandlers } from "../worlds/outfit-handlers";

const MIGRATIONS = path.join(import.meta.dirname, "migrations");
const FONTS = path.join(import.meta.dirname, "fonts");

/** Opens the database and the doors for the extension, agents and programs. All close when the app quits. */
export const startCore = async (): Promise<void> => {
  const db = openDatabase(path.join(app.getPath("userData"), "storypilot.db"), MIGRATIONS);
  adoptOldPlaces(db);
  const folder = path.join(app.getPath("userData"), "pictures");
  const context: CoreContext = { copyOutfit: outfitCopier(folder, CLOTHES_FILES), db };
  ipcMain.handle(RUN_COMMAND_CHANNEL, (_event, name: unknown, input: unknown) =>
    runCommand(context, name, input),
  );

  // Set once the card of the local API has its handlers.
  let showLocalApi = (): void => undefined;
  const warnings = createWarningLock(
    createWarningFile(path.join(app.getPath("userData"), "warnings.json")),
    () => {
      showLocalApi();
    },
  );
  // The queue of an earlier version saved its warning only in the database.
  const queueWarning = savedWarning(db);
  if (queueWarning !== undefined) {
    warnings.lock("flow", queueWarning);
  }
  const chrome = createChromeJobs(
    readAccounts,
    warnings,
    () => "lift the warning in StoryPilot under Chrome",
  );
  registerAccountHandlers();
  const services = await openServiceState();
  const plugins = createPluginFolder(path.join(app.getPath("userData"), "plugins"));
  await plugins.load();
  registerServiceHandlers(services, plugins);
  const pluginSettings = await openPluginSettings();
  registerPluginHandlers(services, pluginSettings, plugins);
  const recordings = path.join(app.getPath("userData"), "recordings");
  const speak = createChosenSpeaker(services.read);
  const recorder = createVoiceRecorder({
    db,
    folder: recordings,
    onChange: showRecorderState,
    speak,
  });
  registerVoiceHandlers({ db, folder: recordings, recorder, speak });
  const videos = path.join(app.getPath("userData"), "videos");
  const video = createVideoMaker({
    db,
    folders: { fonts: FONTS, pictures: folder, recordings, videos },
    onChange: showVideoState,
  });
  await video.removeLeftovers();
  registerVideoHandlers(video);
  const quit = new AbortController();
  const sources = createChosenSources({
    flow: createFlowSource(chrome),
    gemini: createGeminiSource(chrome),
    plugins: plugins.read,
    quit: quit.signal,
    read: services.read,
    readSettings: pluginSettings.read,
    // The Node inside Electron, so that the user needs none.
    runtime: { env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" }, file: process.execPath },
  });
  const pictures = createPictureMaker({
    folder,
    onChange: showPictureState,
    source: sources.picture,
    warning: warnings.read("flow"),
    onWarningSeen: () => {
      warnings.unlock("flow");
    },
  });
  registerPictureHandlers({ db, folder, pictures });
  registerCharacterHandlers({ db, folder, pictures });
  registerOutfitHandlers({ db, folder, pictures });
  registerPlaceHandlers({ db, folder, pictures });
  const toolContext: ToolContext = { ...context, folder, fonts: FONTS, pictures };
  ipcMain.handle(RUN_TOOL_CHANNEL, (_event, name: unknown, input: unknown) =>
    runTool(toolContext, name, input),
  );
  registerEpisodeCoverHandlers({ db, folder, fonts: FONTS, pictures });
  const queue = createPictureQueue({ db, folder, onChange: showQueueState, pictures });
  registerStoryboardHandlers({ db, folder, queue });
  const chat = createChatWriter({
    onChange: showChatState,
    source: sources.chat,
    warning: warnings.read("gemini"),
    onWarningSeen: () => {
      warnings.unlock("gemini");
    },
  });
  registerChatHandlers(chat);
  registerScriptHandlers({ chat, db });
  const postiz = await openPostizLink(db);
  const publisher = createPublisher({
    client: postiz.client,
    cover: (episodeId, language) => {
      const picture = findApprovedCover(db, episodeId, language);
      return Promise.resolve(picture && path.join(folder, picture));
    },
    db,
    onChange: showPublishState,
    video: async (episodeId, language) => {
      const state = await video.read(episodeId, language);
      const file = await video.find(episodeId, language);
      return state.video && file
        ? { isCurrent: state.video.isCurrent, key: file.key, path: file.path }
        : undefined;
    },
  });
  registerPublishHandlers({ chat, db, postiz, publisher });
  // A request that the app did not see the end of is checked now.
  if (listPosts(db).some(({ state }) => state === "sending")) {
    void publisher.refresh().catch(() => undefined);
  }

  const link = await openExtensionLink({
    hostName: "StoryPilot",
    onConnected: chrome.onConnected,
    onStatus: showExtensionStatus,
    port: APP_PORT,
    store: createEncryptedStore("extension-pairing.bin", pairingSchema),
  });
  registerExtensionHandlers(link);

  const mcp = await openMcpLink({
    context: toolContext,
    onChange: () => {
      sendToWindows(DATA_CHANGED_CHANNEL, undefined);
    },
    port: MCP_PORT,
    store: createEncryptedStore("mcp-token.bin", tokenSchema),
    version: app.getVersion(),
  });
  registerMcpHandlers(mcp);

  const localApi = await openApiLink({
    conversations: createConversationFile(
      path.join(app.getPath("userData"), "api-conversations.json"),
    ),
    flowProject: createFlowProjectFile(path.join(app.getPath("userData"), "api-flow-project.json")),
    hostName: "StoryPilot",
    jobs: chrome.api,
    onActivity: () => {
      showLocalApi();
    },
    port: API_PORT,
    store: createEncryptedStore("api-key.bin", tokenSchema),
  });
  showLocalApi = registerLocalApiHandlers({
    link: localApi,
    unlockSite: createSiteUnlock({ chat, pictures, queue, warnings }),
    warnings,
  });

  app.on("will-quit", () => {
    // First, so closing the connection is not taken for a failed picture.
    queue.close();
    recorder.stop();
    video.stop();
    publisher.stop();
    quit.abort();
    void mcp.close();
    // Before the connection, so that the orders to stop still reach the extension.
    void localApi.close();
    link.close();
    closeDatabase(db);
  });
};
