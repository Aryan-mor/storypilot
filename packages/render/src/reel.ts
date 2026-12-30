import type { Language } from "@packages/db/episodes/languages";

export type { Language };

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
  /** Shown near the top during the first picture. */
  hook?: string;
  language: Language;
  /** An audio file to loop quietly under the voice. */
  music?: string;
  shots: readonly Shot[];
}
