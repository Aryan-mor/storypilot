export const PLATFORMS = ["instagram", "youtube"] as const;
export type Platform = (typeof PLATFORMS)[number];

/** A channel that is connected in Postiz. */
export interface Channel {
  id: string;
  /** Switched off in Postiz. */
  isOff: boolean;
  name: string;
  platform: Platform;
  /** What Postiz calls it, such as `instagram-standalone`. */
  provider: string;
}
