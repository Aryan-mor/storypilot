import { z } from "zod";
import { readJsonFile, writeJsonFile } from "../../json-file";
import { conversationSchema, type ConversationStore } from "./conversations";

const fileSchema = z.array(conversationSchema);

/** Keeps the conversations in a JSON file. A file that cannot be read is started anew. */
export const createConversationFile = (file: string): ConversationStore => ({
  read: () => {
    try {
      return readJsonFile(file, fileSchema) ?? [];
    } catch {
      return [];
    }
  },
  write: (conversations) => {
    writeJsonFile(file, conversations);
  },
});
