import { z } from "zod";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { Language } from "@packages/db/episodes/languages";
import { findEpisodeText, saveEpisodeText } from "@packages/db/posts/query";
import { isQuestionEnding } from "@packages/db/scripts/endings";
import type { Script } from "@packages/db/scripts/query";
import { continueInvite } from "@packages/render/card-words";
import type { ChatWriter } from "../chat/chat-writer";
import { chatOf } from "../chat/story-chat";
import { mustFindEpisode } from "../episodes/must-find-episode";
import type { Problem } from "../problem";
import { findSpokenScript, sourceLanguage } from "../scripts/spoken-script";
import { MAX_CAPTION_LENGTH, MAX_HASHTAGS, MAX_TITLE_LENGTH, MIN_HASHTAGS } from "./publish-limits";
import { postTextSchema, type PostText } from "./text-schema";

const LANGUAGES = { en: "English", fa: "colloquial Persian" } as const;

// Room for the hashtags.
const WANTED_CAPTION_LENGTH = MAX_CAPTION_LENGTH / 4;

const linesOf = (script: Script): string =>
  script.scenes
    .flatMap(({ shots }) => shots.flatMap(({ lines }) => lines.map(({ text }) => text)))
    .join("\n");

const textIntro = (ending: Script["ending"]): string => {
  if (ending === "end_of_story") {
    return "Write the text that stands under a short vertical video on Instagram and YouTube. The video tells a story with pictures and spoken lines, and this episode is the end of the story.";
  }
  if (ending === "to_be_continued") {
    return "Write the text that stands under a short vertical video on Instagram and YouTube. The video tells a story with pictures and spoken lines, and it stops so the story can go on later.";
  }
  return "Write the text that stands under a short vertical video on Instagram and YouTube. The video tells a story with pictures and spoken lines, and the viewers vote on how it goes on.";
};

const captionRule = (ending: Script["ending"], language: keyof typeof LANGUAGES): string => {
  if (isQuestionEnding(ending)) {
    return `- caption: at most ${WANTED_CAPTION_LENGTH} characters. It never gives away how the story ends, and it ends with the vote question. Do not ask the viewers to like. They vote by commenting a number.`;
  }
  if (ending === "to_be_continued") {
    return `- caption: at most ${WANTED_CAPTION_LENGTH} characters. It never gives away how the story ends, and it ends with: ${continueInvite(language).line} Do not ask the viewers to like or to vote. Do not say that the next episode depends on comments.`;
  }
  return `- caption: at most ${WANTED_CAPTION_LENGTH} characters. It never gives away how the story ends. Do not ask the viewers to like, comment or vote.`;
};

const prompt = (
  script: Script,
  language: keyof typeof LANGUAGES,
  before: PostText | undefined,
  notes: string | undefined,
): string =>
  [
    textIntro(script.ending),
    `The spoken lines of the video:\n${linesOf(script)}`,
    ...(isQuestionEnding(script.ending)
      ? [
          `The vote at the end:\n${script.question}\n${script.options.map((option) => `- ${option}`).join("\n")}`,
        ]
      : []),
    [
      "Rules:",
      `- Everything is in ${LANGUAGES[language]}. Hashtags can also be English.`,
      `- title: for YouTube, at most ${MAX_TITLE_LENGTH} characters. It makes people curious.`,
      captionRule(script.ending, language),
      `- hashtags: ${MIN_HASHTAGS} to ${MAX_HASHTAGS}, without spaces.`,
      "- Do not use the signs < and >.",
    ].join("\n"),
    ...(before ? [`The text now:\n${JSON.stringify(before)}`] : []),
    ...(notes ? [`Change this:\n${notes}`] : []),
    'Answer with one JSON object in one code block and nothing else. Mark the code block as text (```text), not as json. The form is:\n\n{"title": "...", "caption": "...", "hashtags": ["#..."]}',
  ].join("\n\n");

/** Reads the text of an answer. The error says why it cannot be used. */
export const readTextAnswer = (answer: string): PostText => {
  let value: unknown;
  try {
    value = JSON.parse(answer);
  } catch {
    throw new Error("The answer is cut off or not valid JSON. Ask again.");
  }
  const result = postTextSchema.safeParse(value);
  if (!result.success) {
    throw new Error(`The text cannot be used. ${z.prettifyError(result.error)}`);
  }
  return result.data;
};

/** Has the chat write the title, caption and hashtags of an episode, or change them by `notes`. */
export const startText = (
  { chat, db }: { chat: ChatWriter; db: Database },
  episodeId: EpisodeId,
  notes?: string,
  language?: Language,
): Problem | { ok: true } => {
  const episode = mustFindEpisode(db, episodeId);
  const wanted = language ?? sourceLanguage(db, episodeId);
  const script = findSpokenScript(db, episodeId, wanted);
  if (!script) {
    throw new Error("This episode has no script yet");
  }
  const saved = findEpisodeText(db, episodeId, wanted);
  const before = saved && {
    caption: saved.caption,
    hashtags: saved.hashtags,
    title: saved.title,
  };
  return chat.send({
    onAnswer: (answer) => {
      saveEpisodeText(db, episodeId, wanted, readTextAnswer(answer));
      return undefined;
    },
    prompt: prompt(script, wanted, notes ? before : undefined, notes),
    subject: "text",
    target: chatOf(db, episode),
  });
};
