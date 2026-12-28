import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createConversationFile } from "./conversation-file";
import { createConversationBook } from "./conversations";

let folder: string;

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "conversations-"));
});

afterEach(() => {
  rmSync(folder, { force: true, recursive: true });
});

describe("the file of the conversations", () => {
  const file = (): string => path.join(folder, "conversations.json");

  it("gives back what was saved", () => {
    const book = createConversationBook(createConversationFile(file()));
    const conversation = book.create({ history: null });
    book.save(conversation);
    expect(createConversationFile(file()).read()).toEqual([conversation]);
  });

  it("starts anew when there is no file or it cannot be read", () => {
    expect(createConversationFile(file()).read()).toEqual([]);
    writeFileSync(file(), "not json");
    expect(createConversationFile(file()).read()).toEqual([]);
  });
});
