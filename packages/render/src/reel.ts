import type { Language } from "@packages/db/episodes/languages";
import type { Motion } from "@packages/db/scripts/motions";
import type {
  Framing,
  MusicTrack,
  SfxKind,
  StoryPace,
  SubtitleStyle,
} from "@packages/db/scripts/style-enums";

export type { Framing, Language, Motion, MusicTrack, SfxKind, StoryPace, SubtitleStyle };

/** What a viewer does to vote for an option. */
export type Action = "comment" | "like" | "share";

/** Optional crop focus on a source picture, normalized to [0, 1] with zoom >= 1. */
export interface Crop {
  x?: number | undefined;
  y?: number | undefined;
  zoom?: number | undefined;
}

/** Where a face is in the picture as it fills the screen. Each number is 0 to 1. */
export interface Face {
  height: number;
  width: number;
  x: number;
  y: number;
}

/** One picture, on screen while its lines are spoken. */
export interface Shot {
  /** The place or the time changes here: the picture dips to black between this shot and the one before. */
  dipBefore?: boolean | undefined;
  /**
   * The shot is a clip with its own sound that lasts exactly this many frames. It gets no pause
   * before or after, and its one sound clip starts with it.
   */
  clipFrames?: number | undefined;
  crop?: Crop | undefined;
  /**
   * The face of whoever says each line, null where none is to be seen. The camera flies to them
   * instead of moving as `motion` says.
   */
  faces?: readonly (Face | null)[] | undefined;
  flashback?: boolean | undefined;
  flashbackCaption?: string | undefined;
  framing?: Framing | undefined;
  image: string;
  lines: readonly string[];
  motion: Motion;
  sfx?: SfxKind | undefined;
  /** Keep the take video's own speech audio (for model-voice shots) instead of TTS recordings. */
  useVideoAudio?: boolean | undefined;
  /** Optional local video clip to use instead of the still `image`. */
  video?: string | undefined;
}

export interface CardOption {
  action: Action;
  text: string;
}

/** The vote at the end, with two or three options. */
export interface VoteCard {
  options: readonly CardOption[];
  question: string;
}

/** A title at the end, with no vote. */
export interface TitleCard {
  /** Follow invite under a to-be-continued title. Missing on the end-of-story card. */
  follow?: string;
  title: string;
}

export type Card = VoteCard | TitleCard;

export const isVoteCard = (card: Card): card is VoteCard => "options" in card;

export interface Reel {
  card: Card;
  /** Seconds before the card narration. Missing means the usual short pause. */
  cardLead?: number;
  /** Frame rate of the finished video. Defaults to 30; video episodes use 24. */
  fps?: number | undefined;
  /** Shown near the top during the first picture. */
  hook?: string;
  language: Language;
  /** Pause between spoken lines of a shot, in milliseconds. */
  lineGapMs?: number | undefined;
  /** An audio file to loop quietly under the voice. */
  music?: string;
  /** Editing and camera pace. */
  pace?: StoryPace | undefined;
  shots: readonly Shot[];
  /** Burned-in subtitle treatment. */
  subtitleStyle?: SubtitleStyle | undefined;
}
