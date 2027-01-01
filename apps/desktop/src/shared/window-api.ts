import type { AboutApi } from "./about";
import type { AccountsApi } from "./accounts";
import type { CharactersApi } from "./characters";
import type { ChatApi } from "./chat";
import type { RunCommand } from "./commands";
import type { FlowVideosApi } from "./flow-video";
import type { LocalVideoApi } from "./local-video";
import type { McpApi } from "./mcp";
import type { PicturesApi } from "./pictures";
import type { PlacesApi } from "./places";
import type { PublishApi } from "./publish";
import type { ScriptsApi } from "./scripts";
import type { ServicesApi } from "./services";
import type { StoryboardApi } from "./storyboard";
import type { TabgateApi } from "./tabgate";
import type { TakesApi } from "./takes";
import type { Theme } from "./theme";
import type { VideoApi } from "./video";
import type { VoiceApi } from "./voice";
import type { WorldsApi } from "./worlds";

export const SET_THEME_CHANNEL = "theme:set";

/** What the preload script exposes to the UI as `window.storypilot`. */
export interface WindowApi {
  about: AboutApi;
  accounts: AccountsApi;
  characters: CharactersApi;
  chat: ChatApi;
  flowVideos: FlowVideosApi;
  localVideo: LocalVideoApi;
  mcp: McpApi;
  /** Runs after someone else, such as an agent, changed saved data. Returns a function that stops it. */
  onDataChanged: (onChange: () => void) => () => void;
  pictures: PicturesApi;
  places: PlacesApi;
  platform: NodeJS.Platform;
  publish: PublishApi;
  run: RunCommand;
  scripts: ScriptsApi;
  services: ServicesApi;
  setTheme: (theme: Theme) => Promise<void>;
  storyboard: StoryboardApi;
  tabgate: TabgateApi;
  takes: TakesApi;
  video: VideoApi;
  voice: VoiceApi;
  worlds: WorldsApi;
}
