import { app, ipcMain } from "electron";
import { stat } from "node:fs/promises";
import path from "node:path";
import { createChatWriter } from "@packages/core/chat/chat-writer";
import { runCommand } from "@packages/core/commands";
import type { CoreContext } from "@packages/core/define-command";
import { createFlowQueue } from "@packages/core/flow-video/flow-queue";
import { createPictureMaker } from "@packages/core/pictures/picture-maker";
import { createPublisher } from "@packages/core/publish/publisher";
import { createRenderQueue } from "@packages/core/render-queue/render-queue";
import { adoptOldPlaces } from "@packages/core/storyboard/adopt-places";
import { createPictureQueue, savedWarning } from "@packages/core/storyboard/picture-queue";
import { createTakeMaker } from "@packages/core/takes/take-maker";
import { createVideoMaker } from "@packages/core/video/video-maker";
import { createVoiceRecorder } from "@packages/core/voice/recorder";
import { outfitCopier } from "@packages/core/worlds/outfit-pictures";
import { closeDatabase, openDatabase } from "@packages/db/database";
import { listPosts } from "@packages/db/posts/query";
import { createFaceFinder } from "@packages/faces/find-faces";
import { createEngineLink } from "@packages/local-video/engine-link";
import { readCard } from "@packages/local-video/graphics-card";
import { createWangpEngine } from "@packages/local-video/wangp/wangp-engine";
import { MCP_PORT } from "@packages/mcp/address";
import { tokenSchema } from "@packages/mcp/door/token";
import { openMcpLink } from "@packages/mcp/mcp-link";
import { DATA_CHANGED_CHANNEL, RUN_COMMAND_CHANNEL } from "../../shared/commands";
import { registerAccountHandlers } from "../accounts/account-handlers";
import { readAccounts } from "../accounts/account-store";
import { registerCharacterHandlers } from "../characters/character-handlers";
import { CLOTHES_FILES } from "../characters/clothes-files";
import { registerChatHandlers, showChatState } from "../chat/chat-handlers";
import { createEncryptedStore } from "../encrypted-store";
import { registerFlowVideoHandlers, showFlowVideos } from "../flow-video/flow-video-handlers";
import { registerLocalVideoHandlers } from "../local-video/local-video-handlers";
import { localVideoStore } from "../local-video/local-video-store";
import { createDesktopPowerControl } from "../local-video/power-control";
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
import { cacheTabgateStore } from "../tabgate/cached-store";
import { cancelOnQuit } from "../tabgate/cancel-on-quit";
import { createTabgateChatSource } from "../tabgate/tabgate-chat-source";
import { createTabgateFlowSource } from "../tabgate/tabgate-flow-source";
import {
  isTabgateRegistered,
  registerTabgateHandlers,
  showTabgateState,
} from "../tabgate/tabgate-handlers";
import { createTabgateJobs } from "../tabgate/tabgate-jobs";
import { createTabgateLink } from "../tabgate/tabgate-link";
import { createTabgatePictureSource } from "../tabgate/tabgate-picture-source";
import { createTabgateStore } from "../tabgate/tabgate-store";
import { tabgateWorks } from "../tabgate/tabgate-works";
import { createWarningWatch } from "../tabgate/warning-watch";
import { registerTakesHandlers, showTakeState } from "../takes/takes-handlers";
import { startFaceWorker } from "../video/start-face-worker";
import { registerVideoHandlers, showVideoState } from "../video/video-handlers";
import { createWorkerDetector } from "../video/worker-detector";
import {
  createChosenSpeaker,
  registerVoiceHandlers,
  showRecorderState,
} from "../voice/voice-handlers";
import { registerOutfitHandlers } from "../worlds/outfit-handlers";

const MIGRATIONS = path.join(import.meta.dirname, "migrations");
const FONTS = path.join(import.meta.dirname, "fonts");
const AUDIO = path.join(import.meta.dirname, "audio");
const FACE_FILES = {
  modelDir: path.join(import.meta.dirname, "face-models"),
  wasmDir: path.join(import.meta.dirname, "face-wasm"),
};

/** Opens the database, the connection with tabgate and the door for agents. All close when the app quits. */
export const startCore = async (): Promise<void> => {
  const db = openDatabase(path.join(app.getPath("userData"), "storypilot.db"), MIGRATIONS);
  adoptOldPlaces(db);
  const folder = path.join(app.getPath("userData"), "pictures");
  const context: CoreContext = { copyOutfit: outfitCopier(folder, CLOTHES_FILES), db };
  ipcMain.handle(RUN_COMMAND_CHANNEL, (_event, name: unknown, input: unknown) =>
    runCommand(context, name, input),
  );

  registerAccountHandlers();
  const services = await openServiceState();
  const plugins = createPluginFolder(path.join(app.getPath("userData"), "plugins"));
  await plugins.load();
  registerServiceHandlers(services, plugins);
  const tabgateStore = await cacheTabgateStore(createTabgateStore());
  const tabgate = createTabgateLink({
    isRegistered: isTabgateRegistered,
    onChange: showTabgateState,
    store: tabgateStore,
  });
  registerTabgateHandlers(tabgate, services.read);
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
  const localVideo = createEngineLink({
    createEngine: (engineFolder) => createWangpEngine({ folder: engineFolder }),
    store: localVideoStore,
  });
  const videos = path.join(app.getPath("userData"), "videos");
  const clips = path.join(app.getPath("userData"), "flow-videos");
  const video = createVideoMaker({
    db,
    findFaces: createFaceFinder(createWorkerDetector(() => startFaceWorker(FACE_FILES))),
    folders: { audio: AUDIO, clips, fonts: FONTS, pictures: folder, recordings, videos },
    onChange: showVideoState,
    takesFolder: () => localVideo.current()?.takesFolder,
  });
  await video.removeLeftovers();
  registerVideoHandlers(video);
  const localVideoLogs = path.join(app.getPath("logs"), "local-video");
  registerLocalVideoHandlers(localVideo, localVideoLogs);
  const takes = createTakeMaker({
    db,
    engine: localVideo.current,
    folders: { logs: localVideoLogs, pictures: folder, recordings },
    onChange: showTakeState,
  });
  await takes.removeLeftovers();
  registerTakesHandlers(db, takes);
  const power = createDesktopPowerControl();
  const renderQueue = createRenderQueue({
    db,
    isSendingPost: () => listPosts(db).some(({ state }) => state === "sending"),
    power,
    qualityCheck: async (file) => {
      const info = await stat(file).catch(() => undefined);
      return info && info.size > 0
        ? { ok: true }
        : { ok: false, reason: "Output file is empty or missing" };
    },
    readTempC: async () => (await readCard())?.temperature ?? null,
    takes,
    video,
  });
  const quit = new AbortController();
  const jobs = createTabgateJobs(quit.signal);
  const tabgateTools = { accounts: readAccounts, connection: tabgateStore.current, jobs };
  const sources = createChosenSources({
    flow: createTabgatePictureSource(tabgateTools),
    gemini: createTabgateChatSource(tabgateTools),
    plugins: plugins.read,
    quit: quit.signal,
    read: services.read,
    readSettings: pluginSettings.read,
    // The Node inside Electron, so that the user needs none.
    runtime: { env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" }, file: process.execPath },
  });
  const flowVideos = createFlowQueue({
    clips,
    db,
    onChange: showFlowVideos,
    pictures: folder,
    source: createTabgateFlowSource(tabgateTools),
  });
  registerFlowVideoHandlers(flowVideos);
  const pictures = createPictureMaker({
    folder,
    onChange: showPictureState,
    source: sources.picture,
    warning: savedWarning(db),
  });
  registerPictureHandlers({ db, folder, pictures });
  registerCharacterHandlers({ db, folder, pictures });
  registerOutfitHandlers({ db, folder, pictures });
  registerPlaceHandlers({ db, folder, pictures });
  const queue = createPictureQueue({ db, folder, onChange: showQueueState, pictures });
  registerStoryboardHandlers({ db, folder, queue });
  const chat = createChatWriter({
    onChange: showChatState,
    source: sources.chat,
  });
  registerChatHandlers(chat);
  registerScriptHandlers({ chat, db });
  const postiz = await openPostizLink(db);
  const publisher = createPublisher({
    client: postiz.client,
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

  const mcp = await openMcpLink({
    context,
    services: {
      chat,
      clothes: CLOTHES_FILES,
      flowVideos,
      folder,
      localVideo,
      pictures,
      postiz,
      publisher,
      queue,
      recorder,
      renderQueue,
      tabgate: {
        read: async () => ({
          ...(await tabgate.readWithVersion()),
          isUsedFor: tabgateWorks(services.read()),
        }),
      },
      takes,
      video,
    },
    onChange: () => {
      sendToWindows(DATA_CHANGED_CHANNEL, undefined);
    },
    port: MCP_PORT,
    store: createEncryptedStore("mcp-token.bin", tokenSchema),
    version: app.getVersion(),
  });
  registerMcpHandlers(mcp);

  const warningWatch = createWarningWatch({
    read: tabgate.read,
    sites: [
      {
        isWarned: () => {
          const paused = queue.state();
          return pictures.isWarned() || (paused.state === "paused" && paused.isWarning);
        },
        site: "flow",
        warningGone: () => {
          queue.warningGone();
          pictures.warningGone();
        },
      },
      {
        isWarned: chat.isWarned,
        site: "gemini",
        warningGone: chat.warningGone,
      },
    ],
  });
  // A warning from before the app was closed can be lifted by now.
  void warningWatch.look().catch(() => undefined);
  cancelOnQuit({
    app,
    jobs,
    quit,
    stopWork: () => {
      queue.close();
    },
  });

  // Videos that were asked for before the app was closed are taken up again.
  flowVideos.resume();

  app.on("will-quit", () => {
    // First, so closing the connection is not taken for a failed picture.
    queue.close();
    // Before the database closes. It cancels nothing in tabgate.
    flowVideos.close();
    recorder.stop();
    renderQueue.stop();
    takes.stop();
    video.stop();
    publisher.stop();
    warningWatch.close();
    tabgate.close();
    quit.abort();
    void mcp.close();
    closeDatabase(db);
  });
};
