import type { MusicTrack, StoryPace, SubtitleStyle } from "../scripts/style-enums";

/** Shortest spoken length of a new story. */
export const DEFAULT_MIN_SECONDS = 60;
/** Longest finished video of a new story, including the end card. */
export const DEFAULT_MAX_SECONDS = 180;
/** Default editing pace of a new story. */
export const DEFAULT_PACE: StoryPace = "fast";
/** Default pause between spoken lines in a shot, in milliseconds. */
export const DEFAULT_LINE_GAP_MS = 150;
/** Default background music bed of a new story. */
export const DEFAULT_MUSIC_TRACK: MusicTrack = "tense";
/** Default burned-in subtitle style of a new story. */
export const DEFAULT_SUBTITLE_STYLE: SubtitleStyle = "band";
