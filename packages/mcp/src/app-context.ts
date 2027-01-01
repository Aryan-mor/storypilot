import type { ClothesFiles } from "@packages/core/characters/sheets";
import type { ChatWriter } from "@packages/core/chat/chat-writer";
import type { CoreContext } from "@packages/core/define-command";
import type { FlowQueue } from "@packages/core/flow-video/flow-queue";
import type { PictureMaker } from "@packages/core/pictures/picture-maker";
import type { PostizAccess } from "@packages/core/publish/publish-views";
import type { Publisher } from "@packages/core/publish/publisher";
import type { RenderQueue } from "@packages/core/render-queue/render-queue";
import type { PictureQueue } from "@packages/core/storyboard/picture-queue";
import type { TakeMaker } from "@packages/core/takes/take-maker";
import type { VideoMaker } from "@packages/core/video/video-maker";
import type { VoiceRecorder } from "@packages/core/voice/recorder";
import type { EngineLink } from "@packages/local-video/engine-link";
import type { TabgateReport } from "./tabgate/tabgate-tools";

/**
 * The running parts of the app that its buttons use. The tools get the same objects, so both share
 * one queue and one set of checks.
 */
export interface AppServices {
  chat: ChatWriter;
  clothes: ClothesFiles;
  /** The scenes of episodes and the queue of their Flow videos. */
  flowVideos: FlowQueue;
  /** Where the pictures are saved. */
  folder: string;
  /** Only read: choosing the engine is the user's. */
  localVideo: Pick<EngineLink, "read">;
  pictures: PictureMaker;
  postiz: PostizAccess;
  publisher: Publisher;
  queue: PictureQueue;
  recorder: VoiceRecorder;
  renderQueue: RenderQueue;
  /** Only read: connecting tabgate is the user's. */
  tabgate: { read: () => Promise<TabgateReport> };
  takes: TakeMaker;
  video: VideoMaker;
}

export type AppContext = AppServices & Pick<CoreContext, "db">;
