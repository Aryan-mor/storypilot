import type { AboutApi } from "./about";
import type { AccountsApi } from "./accounts";
import type { CharactersApi } from "./characters";
import type { ChatApi } from "./chat";
import type { RunCommand } from "./commands";
import type { EpisodeCoversApi } from "./episode-covers";
import type { ExtensionApi } from "./extension";
import type { LocalApi } from "./local-api";
import type { McpApi } from "./mcp";
import type { PicturesApi } from "./pictures";
import type { PlacesApi } from "./places";
import type { PublishApi } from "./publish";
import type { ScriptsApi } from "./scripts";
import type { ServicesApi } from "./services";
import type { StoryboardApi } from "./storyboard";
import type { Theme } from "./theme";
import type { RunTool } from "./tools";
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
  episodeCovers: EpisodeCoversApi;
  extension: ExtensionApi;
  localApi: LocalApi;
  mcp: McpApi;
  /** Runs after someone else, such as an agent, changed saved data. Returns a function that stops it. */
  onDataChanged: (onChange: () => void) => () => void;
  pictures: PicturesApi;
  places: PlacesApi;
  platform: NodeJS.Platform;
  publish: PublishApi;
  run: RunCommand;
  runTool: RunTool;
  scripts: ScriptsApi;
  services: ServicesApi;
  setTheme: (theme: Theme) => Promise<void>;
  storyboard: StoryboardApi;
  video: VideoApi;
  voice: VoiceApi;
  worlds: WorldsApi;
}
