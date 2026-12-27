import type { Database } from "@packages/db/database";
import type { Episode } from "@packages/db/episodes/table";
import { setGeminiChat } from "@packages/db/stories/query";
import { mustFindStory } from "../stories/must-find-story";
import type { ChatTarget } from "./chat-source";

/** The chat of the story, which all of its episodes share. */
export const chatOf = (db: Database, { id, storyId }: Episode): ChatTarget => ({
  chat: mustFindStory(db, storyId).geminiChatPath,
  episodeId: id,
  onOpened: (path) => {
    setGeminiChat(db, storyId, path);
  },
});
