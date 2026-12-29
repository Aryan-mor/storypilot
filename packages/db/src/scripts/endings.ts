/** How an episode closes. A missing value is a question, which is how every older script ends. */
export const EPISODE_ENDINGS = ["question", "to_be_continued", "end_of_story"] as const;

export type EpisodeEnding = (typeof EPISODE_ENDINGS)[number];

export const isQuestionEnding = (ending: EpisodeEnding): boolean => ending === "question";
