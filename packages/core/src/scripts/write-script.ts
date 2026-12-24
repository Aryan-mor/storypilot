import { listCharacters } from "@packages/db/characters/query";
import type { Database } from "@packages/db/database";
import { approveScript, findScript } from "@packages/db/scripts/query";
import type { ScriptId } from "@packages/db/scripts/script-id";
import { describeStory, setGeminiChat } from "@packages/db/stories/query";
import type { StoryId } from "@packages/db/stories/story-id";
import type { Story } from "@packages/db/stories/table";
import type { ChatTarget, ChatWriter } from "../chat/chat-writer";
import type { Problem } from "../problem";
import { mustFindStory } from "../stories/must-find-story";
import { createCast } from "./cast";
import { keepScript, type ScriptWish } from "./keep-script";
import { readScriptAnswer } from "./read-answer";
import { changePrompt, writePrompt, type StoryBrief } from "./script-prompt";

export interface ScriptTools {
  chat: ChatWriter;
  db: Database;
}

const storyChat = (db: Database, { geminiChatPath, id }: Story): ChatTarget => ({
  chat: geminiChatPath,
  onOpened: (path) => {
    setGeminiChat(db, id, path);
  },
  storyId: id,
});

const toBrief = (db: Database, { id, title }: Story, wish: ScriptWish): StoryBrief => ({
  ...wish,
  cast: createCast(listCharacters(db, id)),
  title,
});

const ask = (
  { chat, db }: ScriptTools,
  story: Story,
  { cast, idea, language }: StoryBrief,
  prompt: string,
): Problem | { ok: true } =>
  chat.send({
    onAnswer: (answer) => {
      keepScript(db, story.id, { idea, language }, readScriptAnswer(answer, cast));
    },
    prompt,
    target: storyChat(db, story),
  });

/** Has Gemini write the script, which then waits for the user's approval. */
export const startScript = (
  tools: ScriptTools,
  storyId: StoryId,
  wish: ScriptWish,
): Problem | { ok: true } => {
  const { db } = tools;
  const story = mustFindStory(db, storyId);
  if (!findScript(db, storyId)) {
    // Keeps what the user typed. A script that is there still belongs to the old idea.
    describeStory(db, storyId, wish);
  }
  const brief = toBrief(db, story, wish);
  return ask(tools, story, brief, writePrompt(brief));
};

/** Has Gemini change the script. The new version waits for the user's approval again. */
export const changeScript = (
  tools: ScriptTools,
  storyId: StoryId,
  notes: string,
): Problem | { ok: true } => {
  const { db } = tools;
  const story = mustFindStory(db, storyId);
  const { idea, language } = story;
  const script = findScript(db, storyId);
  if (!script || idea === null || language === null) {
    throw new Error("This story has no script yet");
  }
  const brief = toBrief(db, story, { idea, language });
  return ask(tools, story, brief, changePrompt(brief, script, notes));
};

/** Only for the user's own click. This must never become a command, because an agent could run it. */
export const approveStoryScript = (db: Database, storyId: StoryId, id: ScriptId): void => {
  if (!approveScript(db, storyId, id)) {
    throw new Error("This script was replaced. Read the new one first");
  }
};
