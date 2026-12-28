export const READ_VERSION_CHANNEL = "about:version";
export const OPEN_REPOSITORY_CHANNEL = "about:repository";

export const REPOSITORY_URL = "https://github.com/Aryan-mor/storypilot";

export interface AboutApi {
  /** Opens the repository in the user's browser. */
  openRepository: () => Promise<void>;
  readVersion: () => Promise<string>;
}
