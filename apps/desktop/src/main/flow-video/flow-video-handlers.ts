import { BrowserWindow, dialog, ipcMain, shell, type IpcMainInvokeEvent } from "electron";
import { readFile } from "node:fs/promises";
import type { FlowQueue } from "@packages/core/flow-video/flow-queue";
import { attempt } from "@packages/core/problem";
import { toPictureFile } from "@packages/services/picture-file";
import {
  chooseFlowFrameSchema,
  flowEpisodeSchema,
  flowSceneInputSchema,
  makeFlowVideosSchema,
  saveFlowScenesSchema,
  type FlowVideoResult,
} from "../../shared/flow-video";
import {
  ATTACH_FLOW_VIDEO_CHANNEL,
  CHOOSE_FLOW_FRAME_CHANNEL,
  FLOW_VIDEOS_STATE_CHANNEL,
  MAKE_FLOW_VIDEOS_CHANNEL,
  READ_FLOW_VIDEOS_CHANNEL,
  SAVE_FLOW_SCENES_CHANNEL,
  SHOW_FLOW_VIDEO_CHANNEL,
  STOP_FLOW_VIDEOS_CHANNEL,
} from "../../shared/flow-video-channels";
import { sendToWindows } from "../send-to-windows";

export const showFlowVideos = (): void => {
  sendToWindows(FLOW_VIDEOS_STATE_CHANNEL, undefined);
};

/** Undefined when the user closed the dialog. */
const pickFile = async (
  { sender }: IpcMainInvokeEvent,
  title: string,
  extensions: string[],
): Promise<string | undefined> => {
  const window = BrowserWindow.fromWebContents(sender);
  if (!window) {
    return undefined;
  }
  const { canceled, filePaths } = await dialog.showOpenDialog(window, {
    filters: [{ extensions, name: extensions.join(", ") }],
    properties: ["openFile"],
    title,
  });
  return canceled ? undefined : filePaths[0];
};

export const registerFlowVideoHandlers = (videos: FlowQueue): void => {
  ipcMain.handle(READ_FLOW_VIDEOS_CHANNEL, (_event, input: unknown) =>
    videos.read(flowEpisodeSchema.parse(input).episodeId),
  );
  ipcMain.handle(SAVE_FLOW_SCENES_CHANNEL, (_event, input: unknown) =>
    attempt(async (): Promise<FlowVideoResult> => {
      const { episodeId, scenes } = saveFlowScenesSchema.parse(input);
      return { ok: true, state: await videos.save(episodeId, scenes) };
    }),
  );
  ipcMain.handle(CHOOSE_FLOW_FRAME_CHANNEL, (event, input: unknown) =>
    attempt(async (): Promise<FlowVideoResult> => {
      const { episodeId, frame, remove, sceneId } = chooseFlowFrameSchema.parse(input);
      const isRemoval = frame === "end" && remove === true;
      const file = isRemoval
        ? undefined
        : await pickFile(event, "Choose a frame", ["png", "jpg", "jpeg", "webp"]);
      if (!isRemoval && file === undefined) {
        return { ok: true, state: videos.read(episodeId) };
      }
      const picture = file === undefined ? null : toPictureFile(await readFile(file));
      const change =
        frame === "start" ? { startFrame: picture ?? undefined } : { endFrame: picture };
      const scenes = videos
        .read(episodeId)
        .scenes.map(({ id }) => (id === sceneId ? { id, ...change } : { id }));
      return { ok: true, state: await videos.save(episodeId, scenes) };
    }),
  );
  ipcMain.handle(ATTACH_FLOW_VIDEO_CHANNEL, (event, input: unknown) =>
    attempt(async (): Promise<FlowVideoResult> => {
      const { episodeId, sceneId } = flowSceneInputSchema.parse(input);
      const file = await pickFile(event, "Choose the video of this scene", ["mp4"]);
      if (file !== undefined) {
        await videos.attach(sceneId, file);
      }
      return { ok: true, state: videos.read(episodeId) };
    }),
  );
  ipcMain.handle(MAKE_FLOW_VIDEOS_CHANNEL, (_event, input: unknown) =>
    attempt(() => videos.make(makeFlowVideosSchema.parse(input))),
  );
  ipcMain.handle(STOP_FLOW_VIDEOS_CHANNEL, () => videos.stop());
  ipcMain.handle(SHOW_FLOW_VIDEO_CHANNEL, (_event, input: unknown) =>
    attempt(() => {
      const { episodeId, sceneId } = flowSceneInputSchema.parse(input);
      const file = videos.read(episodeId).scenes.find(({ id }) => id === sceneId)?.videoFile;
      if (!file) {
        throw new Error("This scene has no video yet");
      }
      shell.showItemInFolder(file);
      return { ok: true };
    }),
  );
};
