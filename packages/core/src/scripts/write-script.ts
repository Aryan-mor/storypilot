import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { Language } from "@packages/db/episodes/languages";
import { describeEpisode } from "@packages/db/episodes/query";
import type { Episode } from "@packages/db/episodes/table";
import { isQuestionEnding } from "@packages/db/scripts/endings";
import { approveScript, findScript } from "@packages/db/scripts/query";
import type { ScriptId } from "@packages/db/scripts/script-id";
import { approveScriptVersion, findScriptVersion } from "@packages/db/scripts/version-query";
import { adoptLooks } from "../characters/adopt-looks";
import type { ChatWriter } from "../chat/chat-writer";
import { chatOf } from "../chat/story-chat";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { SCRIPT_PROMPT_CATEGORIES, skillsPrompt } from "../helper-skills/skill-prompt";
import type { Problem } from "../problem";
import { mustFindStory } from "../stories/must-find-story";
import { mustEpisodeLanguage, mustOriginalLanguage } from "../stories/story-languages";
import { adoptPlaces } from "../storyboard/adopt-places";
import { mustFindWorld } from "../worlds/must-find-world";
import { readCast } from "./cast";
import { readEnding } from "./ending";
import { keepScript, type ScriptWish } from "./keep-script";
import { resolveLooks } from "./known-looks";
import { readKnownPlaces, resolvePlaces } from "./known-places";
import { readScriptAnswer } from "./read-answer";
import { changePrompt, reviewPrompt, writePrompt, type StoryBrief } from "./script-prompt";
import { voteReady } from "./vote";

export interface ScriptTools {
  chat: ChatWriter;
  db: Database;
}

const toBrief = (
  db: Database,
  { id, number, storyId, visuals }: Episode,
  wish: ScriptWish & { language: Language },
): StoryBrief => {
  const { maxSeconds, minSeconds, pace, title, world } = mustFindStory(db, storyId);
  return {
    ...wish,
    cast: readCast(db, id),
    ending: wish.ending ?? "question",
    episodeNumber: number,
    maxSeconds,
    minSeconds,
    pace,
    places: readKnownPlaces(db, id),
    skills: skillsPrompt(db, storyId, SCRIPT_PROMPT_CATEGORIES),
    title,
    visuals,
    world: mustFindWorld(db, world),
  };
};

const UNCHECKED = "The script is saved, but it was not checked. ";

/**
 * Sends the request and then has what it wrote checked. The first version is saved at once, so
 * a check that fails or is stopped loses nothing.
 */
const ask = (
  { chat, db }: ScriptTools,
  episode: Episode,
  brief: StoryBrief,
  prompt: string,
  notes?: string,
): Problem | { ok: true } => {
  const { cast, ending, idea, language, places } = brief;
  const keep = (answer: string): void => {
    const script = resolveLooks(
      cast,
      resolvePlaces(places, readScriptAnswer(answer, cast, ending)),
    );
    keepScript(db, episode.id, { ending, idea, language }, script);
  };
  return chat.send({
    onAnswer: (answer) => {
      keep(answer);
      // Read again, because the first message may have opened a new chat.
      const target = chatOf(db, mustFindEpisode(db, episode.id));
      return {
        failurePrefix: UNCHECKED,
        isCheck: true,
        onAnswer: (checked) => {
          // A new chat never saw the script, so what it answers is something else.
          if (chatOf(db, mustFindEpisode(db, episode.id)).chat !== target.chat) {
            throw new Error("The chat in Gemini was gone.");
          }
          keep(checked);
          return undefined;
        },
        prompt: reviewPrompt(brief, notes),
        target,
      };
    },
    prompt,
    target: chatOf(db, episode),
  });
};

/** Has the chat write the script, which then waits for the user's approval. */
export const startScript = (
  tools: ScriptTools,
  episodeId: EpisodeId,
  wish: ScriptWish,
): Problem | { ok: true } => {
  const { db } = tools;
  const episode = mustFindEpisode(db, episodeId);
  const language = mustOriginalLanguage(mustFindStory(db, episode.storyId));
  if (wish.language !== undefined) {
    mustEpisodeLanguage(db, episodeId, wish.language);
  }
  const nextWish = { ...wish, language };
  if (!findScript(db, episodeId)) {
    // Keeps what the user typed. A script that is there still belongs to the old idea.
    describeEpisode(db, episodeId, { idea: nextWish.idea, language });
  }
  const brief = toBrief(db, episode, nextWish);
  return ask(tools, episode, brief, writePrompt(brief, readEnding(db, episode)));
};

/** Has the chat change the script. The new version waits for the user's approval again. */
export const changeScript = (
  tools: ScriptTools,
  episodeId: EpisodeId,
  notes: string,
): Problem | { ok: true } => {
  const { db } = tools;
  const episode = mustFindEpisode(db, episodeId);
  const { idea, language } = episode;
  const script = findScript(db, episodeId);
  if (!script || idea === null || language === null) {
    throw new Error("This episode has no script yet");
  }
  const brief = toBrief(db, episode, { ending: script.ending, idea, language });
  return ask(tools, episode, brief, changePrompt(brief, script, notes), notes);
};

/**
 * Its new looks and places enter the library too. For the user's click, or their agent through the
 * MCP tool for it. Never a command.
 */
export const approveEpisodeScript = (db: Database, episodeId: EpisodeId, id: ScriptId): void => {
  mustFindEpisode(db, episodeId);
  const script = findScript(db, episodeId);
  if (script?.id !== id) {
    throw new Error("This script was replaced. Read the new one first");
  }
  if (!voteReady(script)) {
    throw new Error("A question ending needs a question and 2 or 3 options");
  }
  db.transaction(() => {
    if (!approveScript(db, episodeId, id)) {
      throw new Error("This script was replaced. Read the new one first");
    }
    adoptLooks(db, episodeId);
    adoptPlaces(db, episodeId);
  });
};

/** For the user's click, or their agent through the MCP tool for it. Never a command. */
export const approveEpisodeVersion = (
  db: Database,
  episodeId: EpisodeId,
  language: Language,
): void => {
  mustEpisodeLanguage(db, episodeId, language);
  const version = findScriptVersion(db, episodeId, language);
  if (!version) {
    throw new Error("This language has no lines yet. Write them first");
  }
  const script = findScript(db, episodeId);
  const expected = (script?.scenes ?? []).flatMap(({ shots }) =>
    shots.flatMap((shot) => shot.lines.map((_line, position) => `${shot.id}:${String(position)}`)),
  );
  const saved = new Set(
    version.lines.map(({ position, shotId }) => `${shotId}:${String(position)}`),
  );
  const voteComplete =
    script !== undefined &&
    (!isQuestionEnding(script.ending) ||
      (version.question.trim() !== "" &&
        version.options.length === script.options.length &&
        version.options.every((option) => option.trim() !== "")));
  const complete =
    script !== undefined &&
    expected.length > 0 &&
    expected.every((key) => saved.has(key)) &&
    version.hook.trim() !== "" &&
    voteComplete;
  if (!complete) {
    throw new Error("Some lines of this language are missing. Write them again first");
  }
  approveScriptVersion(db, episodeId, language);
};
