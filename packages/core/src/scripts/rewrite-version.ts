import { z } from "zod";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { languageWriting, type Language } from "@packages/db/episodes/languages";
import { isQuestionEnding } from "@packages/db/scripts/endings";
import { findScript } from "@packages/db/scripts/query";
import { findScriptVersion, saveScriptVersion } from "@packages/db/scripts/version-query";
import type { ChatWriter } from "../chat/chat-writer";
import { chatOf } from "../chat/story-chat";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { skillsPrompt, TRANSLATION_PROMPT_CATEGORIES } from "../helper-skills/skill-prompt";
import type { Problem } from "../problem";
import {
  cardReserveSeconds,
  pauseReserveSeconds,
  spokenMaxSeconds,
  VOTE_CARD_RESERVE_SECONDS,
} from "../stories/episode-length";
import { mustFindStory } from "../stories/must-find-story";
import { mustEpisodeLanguage } from "../stories/story-languages";
import { OPTION_COUNT, TEXT_LENGTHS } from "./script-limits";
import { sourceLanguage } from "./spoken-script";

const answerSchema = z.object({
  hook: z.string().trim().min(1).max(TEXT_LENGTHS.hook),
  lines: z.array(
    z.object({
      style: z.string().trim().min(1).max(TEXT_LENGTHS.style),
      text: z.string().trim().min(1).max(TEXT_LENGTHS.lineText),
    }),
  ),
  options: z
    .array(z.string().trim().min(1).max(TEXT_LENGTHS.option))
    .max(OPTION_COUNT.max)
    .default([]),
  question: z.string().trim().max(TEXT_LENGTHS.question).default(""),
  teaser: z.string().trim().max(TEXT_LENGTHS.teaser).default(""),
});

const sourceLines = (script: NonNullable<ReturnType<typeof findScript>>) =>
  script.scenes.flatMap(({ shots }) =>
    shots.flatMap((shot) =>
      shot.lines.map((line, position) => ({
        position,
        shotId: shot.id,
        speaker: line.speaker,
        style: line.style,
        text: line.text,
      })),
    ),
  );

const closeNote = (script: NonNullable<ReturnType<typeof findScript>>): string => {
  if (isQuestionEnding(script.ending)) {
    return `Vote: ${script.question}\n${script.options.map((option) => `- ${option}`).join("\n")}`;
  }
  if (script.ending === "end_of_story") {
    return "This episode is the end of the story. Do not add a question or options.";
  }
  return `This episode stops so the story can go on later. Do not add a question or options. Translate the closing teaser as one short question about this episode's cliffhanger and its main character, ending with a question mark. Do not write a follow invite; the app adds the fixed follow text.\nTeaser: ${script.teaser}`;
};

const answerForm = (ending: NonNullable<ReturnType<typeof findScript>>["ending"]): string => {
  const start =
    "Answer with one JSON object in one code block and nothing else. Mark the code block as text (```text), not as json. The form is:";
  if (isQuestionEnding(ending)) {
    return `${start}\n\n{"hook":"...","question":"...","options":["..."],"lines":[{"style":"...","text":"..."}]}`;
  }
  if (ending === "to_be_continued") {
    return `${start}\n\n{"hook":"...","teaser":"...","lines":[{"style":"...","text":"..."}]}`;
  }
  return `${start}\n\n{"hook":"...","lines":[{"style":"...","text":"..."}]}`;
};

const prompt = (
  script: NonNullable<ReturnType<typeof findScript>>,
  language: Language,
  notes: string | undefined,
  length: { maxSeconds: number; minSeconds: number },
  skills: string,
): string => {
  const spokenMax = spokenMaxSeconds(length.maxSeconds, script.ending);
  const card = isQuestionEnding(script.ending) ? "vote card" : "end card";
  return [
    `Rewrite the spoken lines of this short video into ${languageWriting(language)}. Keep the same shots, the same speakers and the same order. Keep a similar length: ${String(length.minSeconds)} to ${String(spokenMax)} seconds when spoken. The video adds a short pause before and after every shot, and between lines of the same shot, about ${String(pauseReserveSeconds(length.maxSeconds, script.ending))} seconds together for this length. After the last line comes the ${card}, which takes about ${String(cardReserveSeconds(script.ending))} seconds. Keep the whole finished video, including those pauses and the ${card}, at ${String(length.maxSeconds)} seconds or less.${
      isQuestionEnding(script.ending)
        ? ` Keep the question and each option short, so the vote card stays near ${String(VOTE_CARD_RESERVE_SECONDS)} seconds.`
        : ""
    } Write how people speak, not a word-for-word translation. Picture directions stay unused.`,
    ...(skills ? [skills] : []),
    `Hook: ${script.hook}`,
    closeNote(script),
    `Lines:\n${sourceLines(script)
      .map((line, index) => `${String(index + 1)}. (${line.style}) ${line.text}`)
      .join("\n")}`,
    ...(notes ? [`Change this:\n${notes}`] : []),
    answerForm(script.ending),
  ].join("\n\n");
};

/** Has the chat write colloquial extra-language lines. */
export const rewriteVersion = (
  { chat, db }: { chat: ChatWriter; db: Database },
  episodeId: EpisodeId,
  language: Language,
  notes?: string,
): Problem | { ok: true } => {
  const episode = mustFindEpisode(db, episodeId);
  mustEpisodeLanguage(db, episodeId, language);
  const script = findScript(db, episodeId);
  if (!script?.approvedAt) {
    throw new Error("Approve the script first");
  }
  if (language === sourceLanguage(db, episodeId)) {
    throw new Error("The source language is the script itself");
  }
  const before = findScriptVersion(db, episodeId, language);
  const { maxSeconds, minSeconds } = mustFindStory(db, episode.storyId);
  return chat.send({
    onAnswer: (answer) => {
      let value: unknown;
      try {
        value = JSON.parse(answer);
      } catch {
        throw new Error("The answer is cut off or not valid JSON. Ask again.");
      }
      const parsed = answerSchema.safeParse(value);
      if (!parsed.success) {
        throw new Error(`The lines cannot be used. ${z.prettifyError(parsed.error)}`);
      }
      const expected = sourceLines(script);
      if (parsed.data.lines.length !== expected.length) {
        throw new Error("The answer does not have a line for every line of the script");
      }
      const vote = isQuestionEnding(script.ending);
      if (vote && parsed.data.question.trim() === "") {
        throw new Error("The vote must have a question");
      }
      if (vote && parsed.data.options.length !== script.options.length) {
        throw new Error("The vote must have the same number of options as the source script");
      }
      saveScriptVersion(db, episodeId, language, {
        hook: parsed.data.hook,
        lines: expected.map((line, index) => ({
          position: line.position,
          shotId: line.shotId,
          style: parsed.data.lines[index]?.style ?? line.style,
          text: parsed.data.lines[index]?.text ?? line.text,
        })),
        options: vote ? parsed.data.options : [],
        question: vote ? parsed.data.question : "",
        teaser: script.ending === "to_be_continued" ? parsed.data.teaser : "",
      });
      return undefined;
    },
    prompt: prompt(
      script,
      language,
      notes ?? (before ? "Write them again." : undefined),
      { maxSeconds, minSeconds },
      skillsPrompt(db, episode.storyId, TRANSLATION_PROMPT_CATEGORIES),
    ),
    subject: "script",
    target: chatOf(db, episode),
  });
};
