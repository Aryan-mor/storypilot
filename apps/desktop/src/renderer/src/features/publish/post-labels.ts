import type { EpisodePost, Platform } from "../../../../shared/publish";

export const PLATFORM_TITLES = {
  instagram: "Instagram",
  youtube: "YouTube",
} as const satisfies Record<Platform, string>;

/** In the time zone of this computer. */
export const formatTime = (time: Date): string =>
  time.toLocaleString("en", { dateStyle: "medium", timeStyle: "short" });

export const stateText = ({ state, time }: EpisodePost): string => {
  switch (state) {
    case "draft": {
      return "A draft in Postiz, so it will not go out";
    }
    case "failed": {
      return "Failed";
    }
    case "missing":
    case "removed": {
      return "Removed in Postiz";
    }
    case "posted": {
      return `Posted ${formatTime(time)}`;
    }
    case "sending": {
      return `Not confirmed by Postiz, for ${formatTime(time)}`;
    }
    case "unsent": {
      return "Not sent";
    }
    case "waiting": {
      return time > new Date() ? `Waiting for ${formatTime(time)}` : "Going out";
    }
  }
};
