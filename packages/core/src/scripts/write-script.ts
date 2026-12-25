import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { describeEpisode } from "@packages/db/episodes/query";
import type { Episode } from "@packages/db/episodes/table";
import { approveScript, findScript } from "@packages/db/scripts/query";
import type { ScriptId } from "@packages/db/scripts/script-id";
import { setGeminiChat } from "@packages/db/stories/query";
import { adoptLooks } from "../characters/adopt-looks";
import type { ChatTarget } from "../chat/chat-source";
import type { ChatWriter } from "../chat/chat-writer";
import { mustFindEpisode } from "../episodes/must-find-episode";
import type { Problem } from "../problem";
import { mustFindStory } from "../stories/must-find-story";
import { adoptPlaces } from "../storyboard/adopt-places";
import { readCast } from "./cast";
import { readEnding } from "./ending";
import { keepScript, type ScriptWish } from "./keep-script";
import { resolveLooks } from "./known-looks";
import { readKnownPlaces, resolvePlaces } from "./known-places";
import { readScriptAnswer } from "./read-answer";
import { changePrompt, reviewPrompt, writePrompt, type StoryBrief } from "./script-prompt";

export interface ScriptTools {
  chat: ChatWriter;
  db: Database;
}

/** The chat of the story, which all of its episodes share. */
const chatOf = (db: Database, { id, storyId }: Episode): ChatTarget => ({
  chat: mustFindStory(db, storyId).geminiChatPath,
  episodeId: id,
  onOpened: (path) => {
    setGeminiChat(db, storyId, path);
  },
});

const toBrief = (db: Database, { id, number, storyId }: Episode, wish: ScriptWish): StoryBrief => ({
  ...wish,
  cast: readCast(db, id),
  episodeNumber: number,
  places: readKnownPlaces(db, id),
  title: mustFindStory(db, storyId).title,
});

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
  const { cast, idea, language, places } = brief;
  const keep = (answer: string): void => {
    const script = resolveLooks(cast, resolvePlaces(places, readScriptAnswer(answer, cast)));
    keepScript(db, episode.id, { idea, language }, script);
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
        prompt: reviewPrompt(notes),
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
  if (!findScript(db, episodeId)) {
    // Keeps what the user typed. A script that is there still belongs to the old idea.
    describeEpisode(db, episodeId, wish);
  }
  const brief = toBrief(db, episode, wish);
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
  const brief = toBrief(db, episode, { idea, language });
  return ask(tools, episode, brief, changePrompt(brief, script, notes), notes);
};

/**
 * Its new looks and places enter the library too. Only for the user's own click. This must never become a
 * command, because an agent could run it.
 */
export const approveEpisodeScript = (db: Database, episodeId: EpisodeId, id: ScriptId): void => {
  db.transaction(() => {
    if (!approveScript(db, episodeId, id)) {
      throw new Error("This script was replaced. Read the new one first");
    }
    adoptLooks(db, episodeId);
    adoptPlaces(db, episodeId);
  });
};
