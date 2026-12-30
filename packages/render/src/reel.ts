export type Language = "en" | "fa";

/** `pan_left` moves the view from the right edge of the picture to its left. */
export type Motion = "pan_left" | "pan_right" | "push_in" | "static";

/** What a viewer does to vote for an option. */
export type Action = "comment" | "like" | "share";

/** One picture, on screen while its lines are spoken. */
export interface Shot {
  image: string;
  lines: readonly string[];
  motion: Motion;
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

/** The comment invitation under a to-be-continued title. */
export interface TitleInvite {
  /** The invitation as one line, for captions and the video key. */
  line: string;
  /** The sentence above the badge. */
  sentence: string;
  spoken: string;
  word: string;
}

/** A title at the end, with no vote. */
export interface TitleCard {
  invite?: TitleInvite;
  title: string;
}

export type Card = VoteCard | TitleCard;

export const isVoteCard = (card: Card): card is VoteCard => "options" in card;

export interface Reel {
  card: Card;
  /** Shown near the top during the first picture. */
  hook?: string;
  language: Language;
  /** An audio file to loop quietly under the voice. */
  music?: string;
  shots: readonly Shot[];
}
