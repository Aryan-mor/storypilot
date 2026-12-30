import { afterEach, beforeEach, expect, it } from "vitest";
import { closeDatabase } from "@packages/db/database";
import { setShotVideo } from "@packages/db/scripts/query";
import { createChatWriter, type ChatWriter } from "../chat/chat-writer";
import { createFakeChat, type FakeChatStart } from "../chat/fake-chat-source";
import { createTestEpisode, testShot, type TestEpisode } from "./test-episode";
import { writeMovements } from "./write-movements";

let chat: ChatWriter;
let starts: FakeChatStart[];
let test: TestEpisode;

const prompt = (): string => starts.at(-1)?.task.prompt ?? "";
const answer = (clips: readonly object[]): void => {
  starts.at(-1)?.hooks.onAnswer(JSON.stringify({ clips }));
};
const write = () => writeMovements({ chat, db: test.db }, test.episode.id);
const failure = (): string => {
  const state = chat.state();
  return state.state === "failed" ? state.problem : "";
};

beforeEach(() => {
  test = createTestEpisode();
  const fake = createFakeChat();
  starts = fake.starts;
  chat = createChatWriter({ onChange: () => undefined, source: () => fake.source });
});

afterEach(() => {
  closeDatabase(test.db);
});

it("needs an approved script", () => {
  test.save(testShot("One", [test.ida], null));
  expect(write).toThrow("Approve the script first");
});

it("writes a movement for every shot and says who is seen speaking", () => {
  const { approveScript, ida, key, save, shots, tom } = test;
  save(
    testShot("Close-up of Ida", [ida], ida),
    testShot("Ida from behind", [ida], ida),
    testShot("Both at the door", [ida, tom], ida, tom),
  );
  approveScript();
  expect(write()).toEqual({ ok: true });
  expect(chat.state()).toMatchObject({ state: "working", subject: "movements" });
  expect(prompt()).toContain("Clip 1\nPicture: Close-up of Ida");
  expect(prompt()).toContain(`People: ${key(ida)} Ida (a woman with long dark hair)`);
  expect(prompt()).toContain(`Speaks and is in the picture: ${key(ida)}, ${key(tom)}`);
  expect(prompt()).toContain("Nobody turns around");

  answer([
    { clip: 1, movement: "She blinks", speaker: key(ida) },
    { clip: 2, movement: "Her hair moves", speaker: "nobody" },
    { clip: 3, movement: "They breathe", speaker: "both" },
  ]);
  expect(chat.state()).toMatchObject({ state: "done" });
  expect(shots()).toMatchObject([
    { movement: "She blinks", onScreen: { by: "movements", speaker: ida.id } },
    { movement: "Her hair moves", onScreen: { by: "movements", speaker: null } },
    { movement: "They breathe", onScreen: null },
  ]);
  expect(write).toThrow("Every shot has a movement");
});

it("keeps what the user decided and wrote", () => {
  const { approveScript, db, ida, key, save, shots, tom } = test;
  save(testShot("One", [ida], ida), testShot("Two", [ida], ida), testShot("Three", [tom], tom));
  approveScript();
  const [one, two, three] = shots();
  if (!one || !two || !three) {
    throw new Error("No shots");
  }
  setShotVideo(db, one.id, { onScreen: { by: "person", speaker: null } });
  setShotVideo(db, two.id, { movement: "She smiles" });
  setShotVideo(db, three.id, { usesPicture: true });
  write();
  expect(prompt()).not.toContain("Picture: Two");
  expect(prompt()).not.toContain("Picture: Three");
  answer([{ clip: 1, movement: "She blinks", speaker: key(ida) }]);
  expect(shots()).toMatchObject([
    { movement: "She blinks", onScreen: { by: "person", speaker: null } },
    { movement: "She smiles", onScreen: null },
    { movement: "", usesPicture: true },
  ]);
});

it("asks in parts, and says what is saved when a later part fails", () => {
  const { approveScript, ida, save, shots } = test;
  save(
    ...Array.from({ length: 17 }, (_, index) => testShot(`Picture ${String(index)}`, [ida], null)),
  );
  approveScript();
  write();
  const clips = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, index) => ({
      clip: from + index,
      movement: "She blinks",
      speaker: "nobody",
    }));
  answer(clips(1, 15));
  expect(chat.state()).toMatchObject({ state: "working" });
  expect(prompt()).toContain("Clip 16\n");
  answer(clips(16, 16));
  expect(chat.state()).toMatchObject({
    problem: "The first 15 movements are saved. The answer does not have a movement for every shot",
    state: "failed",
  });
  expect(shots().filter(({ movement }) => movement !== "")).toHaveLength(15);

  write();
  expect(prompt()).toContain("Clip 16\n");
  answer(clips(16, 17));
  expect(shots().every(({ movement }) => movement === "She blinks")).toBe(true);
});

it("does not use an answer that is broken or comes too late", () => {
  const { approveScript, ida, save, shots } = test;
  save(testShot("One", [ida], null));
  approveScript();
  write();
  starts.at(-1)?.hooks.onAnswer("no JSON");
  expect(failure()).toContain("not valid JSON");
  write();
  save(testShot("Other", [ida], null));
  answer([{ clip: 1, movement: "She blinks", speaker: "nobody" }]);
  expect(failure()).toContain("has changed");
  expect(shots()).toMatchObject([{ movement: "" }]);
});

it("leaves out words that do not fit a child in the picture", () => {
  const { approveScript, db, ida, save, shots } = test;
  db.$client.prepare("UPDATE characters SET kind = 'girl' WHERE id = ?").run(ida.id);
  save(testShot("Ida plays", [ida], null));
  approveScript();
  write();
  answer([{ clip: 1, movement: "A romantic glance", speaker: "nobody" }]);
  expect(chat.state()).toMatchObject({ state: "done" });
  expect(shots()).toMatchObject([{ movement: "" }]);
});
