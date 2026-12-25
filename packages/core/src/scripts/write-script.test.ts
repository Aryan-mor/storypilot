import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { deleteCharacter, findCharacter, insertCharacter } from "@packages/db/characters/query";
import type { Character } from "@packages/db/characters/table";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import {
  chooseCast,
  chooseEpisodePlaces,
  deleteEpisode,
  findEpisode,
  insertEpisode,
} from "@packages/db/episodes/query";
import type { Episode } from "@packages/db/episodes/table";
import {
  insertPlace,
  listEpisodePlaces,
  listPlaces,
  listProjectsOfPlace,
} from "@packages/db/places/query";
import { insertProject } from "@packages/db/projects/query";
import { findScript } from "@packages/db/scripts/query";
import { findStory, insertStory } from "@packages/db/stories/query";
import type { Story } from "@packages/db/stories/table";
import { geminiChatPathSchema, splitAnswer } from "@packages/protocol/chat";
import type { JobOrder, JobReport } from "@packages/protocol/jobs";
import type { Peer } from "@packages/protocol/peer";
import { createChatWriter, type ChatWriter } from "../chat/chat-writer";
import { runCommand } from "../commands";
import { createChromeJobs } from "../extension-link/chrome-jobs";
import type { ScriptWish } from "./keep-script";
import { approveEpisodeScript, changeScript, startScript } from "./write-script";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");
const CHAT = geminiChatPathSchema.parse("/app/9b17");
const TEXT = { description: "A tall woman, 40", name: "مینا" };
const LOOK = { name: "Main", outfit: "A green coat" };

const shot = (speaker: string, text: string) => ({
  characters: ["c1"],
  lines: [{ speaker, style: "quiet", text }],
  motion: "push_in",
  picture: "Medium shot of مینا at the counter",
});

const ANSWER = {
  hook: "نامه‌ای در نان",
  options: ["بخواند", "بسوزاند"],
  places: [
    { description: "A small bakery with one window", name: "bakery" },
    { description: "A narrow street", name: "street" },
  ],
  question: "مینا چه کند؟",
  scenes: [
    {
      place: "bakery",
      shots: [shot("c1", "این چیه؟"), shot("narrator", "نامه بود.")],
      time: "dawn",
    },
    { place: "street", shots: [shot("narrator", "بیرون رفت.")], time: "morning" },
  ],
};

let chat: ChatWriter;
let db: Database;
let episode: Episode;
let gemini: Peer<JobReport>;
let mina: Character;
let orders: JobOrder[];
let story: Story;

const lastPrompt = (): string => {
  const order = orders.at(-1);
  return order?.type === "chatStart" ? order.prompt : "";
};

/** Gemini's answer to the last message. */
const reply = (value: unknown, path = CHAT): void => {
  const id = orders.at(-1)?.id ?? "";
  gemini.receive({ id, path, type: "chatOpened" });
  for (const part of splitAnswer(JSON.stringify(value))) {
    gemini.receive({ ...part, id, type: "chatAnswerPart" });
  }
};

/** Gemini writes the script and then finds nothing to fix in it. */
const answer = (value: unknown): void => {
  reply(value);
  reply(value);
};

const WISH: ScriptWish = { idea: "A baker finds a letter", language: "fa" };

const start = (wish = WISH): void => {
  expect(startScript({ chat, db }, episode.id, wish)).toEqual({ ok: true });
};

const savedScript = () => {
  const script = findScript(db, episode.id);
  if (!script) {
    throw new Error("No script was saved");
  }
  return script;
};

beforeEach(() => {
  db = openDatabase(":memory:", MIGRATIONS);
  story = insertStory(db, insertProject(db, "Shop").id, "Late letter");
  episode = insertEpisode(db, story.id);
  mina = insertCharacter(db, TEXT, LOOK);
  chooseCast(db, episode.id, [mina.id]);
  const chrome = createChromeJobs();
  chat = createChatWriter({ chrome, onChange: () => undefined });
  orders = [];
  gemini = chrome.onConnected((order) => {
    orders.push(order);
  });
});

afterEach(() => {
  closeDatabase(db);
});

describe("script from Gemini", () => {
  it("is saved in order with the characters of the episode, and waits for approval", () => {
    start();
    expect(lastPrompt()).toContain("c1: مینا");
    expect(lastPrompt()).toContain("Wears: A green coat");
    expect(lastPrompt()).toContain("A baker finds a letter");
    answer(ANSWER);
    expect(chat.state()).toMatchObject({ state: "done" });
    const script = savedScript();
    expect(script).toMatchObject({ approvedAt: null, hook: ANSWER.hook, options: ANSWER.options });
    expect(script.places.map(({ name }) => name)).toEqual(["bakery", "street"]);
    expect(script.scenes.map(({ place, shots }) => [place, shots.length])).toEqual([
      ["bakery", 2],
      ["street", 1],
    ]);
    expect(script.scenes[0]?.shots).toMatchObject([
      { characters: [mina.id], lines: [{ speaker: mina.id, style: "quiet", text: "این چیه؟" }] },
      { lines: [{ speaker: null, text: "نامه بود." }] },
    ]);
    expect(findStory(db, story.id)).toMatchObject({ geminiChatPath: CHAT });
    expect(findEpisode(db, episode.id)).toMatchObject({ language: "fa" });
  });

  it.each([
    [
      "an unknown character",
      { ...ANSWER, scenes: [{ ...ANSWER.scenes[0], shots: [shot("c2", "?")] }] },
      '"c2" is not one of the characters',
    ],
    [
      "an unknown place",
      { ...ANSWER, places: [ANSWER.places[0]] },
      '"street" is not one of the places',
    ],
    [
      "a place changed from a later one",
      {
        ...ANSWER,
        places: [{ ...ANSWER.places[0], changedFrom: "street" }, ANSWER.places[1]],
      },
      '"street" is not an earlier place',
    ],
    ["a missing part", { ...ANSWER, options: ["one"] }, "options"],
  ])("keeps the old script when the new one has %s", (_name, value, problem) => {
    start();
    answer(ANSWER);
    const old = savedScript();
    start();
    answer(value);
    const state = chat.state();
    expect(state.state === "failed" && state.problem).toContain(problem);
    expect(savedScript()).toEqual(old);
  });

  it("keeps which place a changed place comes from, also when Gemini changes the script", () => {
    const places = [
      ANSWER.places[0],
      { changedFrom: "bakery", description: "The window is broken", name: "street" },
    ];
    start();
    answer({ ...ANSWER, places });
    expect(savedScript().places.map(({ changedFrom }) => changedFrom)).toEqual([null, "bakery"]);
    expect(changeScript({ chat, db }, episode.id, "Make it sad")).toEqual({ ok: true });
    expect(lastPrompt()).toContain('{"changedFrom":"bakery","description":"The window is broken"');
  });

  it("is changed in the same chat, with the whole script in the message", () => {
    start();
    answer(ANSWER);
    const old = savedScript();
    approveEpisodeScript(db, episode.id, old.id);
    expect(changeScript({ chat, db }, episode.id, "Make it sad")).toEqual({ ok: true });
    expect(orders.at(-1)).toMatchObject({ chat: CHAT });
    expect(lastPrompt()).toContain("Make it sad");
    expect(lastPrompt()).toContain('"speaker":"narrator","style":"quiet","text":"بیرون رفت."');
    answer({ ...ANSWER, hook: "غم" });
    expect(savedScript()).toMatchObject({ approvedAt: null, hook: "غم" });
    expect(() => {
      approveEpisodeScript(db, episode.id, old.id);
    }).toThrow("This script was replaced");
  });

  it("keeps its idea and language when a new one fails", () => {
    start({ idea: "Only typed", language: "en" });
    expect(findEpisode(db, episode.id)).toMatchObject({ idea: "Only typed", language: "en" });
    answer(ANSWER);
    start();
    answer({});
    expect(findEpisode(db, episode.id)).toMatchObject({ idea: "Only typed", language: "en" });
    start();
    answer(ANSWER);
    expect(findEpisode(db, episode.id)).toMatchObject(WISH);
  });

  it("leaves the other episodes alone and goes to the chat of the story", () => {
    start();
    answer(ANSWER);
    const first = savedScript();
    const second = insertEpisode(db, story.id);
    const wish: ScriptWish = { idea: "She answers the letter", language: "fa" };
    expect(startScript({ chat, db }, second.id, wish)).toEqual({ ok: true });
    expect(orders.at(-1)).toMatchObject({ chat: CHAT });
    expect(lastPrompt()).toContain("Episode: 2");
    expect(chat.state()).toMatchObject({ episodeId: second.id });
    answer({ ...ANSWER, hook: "جواب" });
    expect(findScript(db, second.id)).toMatchObject({ hook: "جواب" });
    expect(savedScript()).toEqual(first);
    expect(findEpisode(db, episode.id)).toMatchObject(WISH);
  });

  it("explains that one of its characters was deleted meanwhile", () => {
    start();
    deleteCharacter(db, mina.id);
    answer(ANSWER);
    expect(chat.state()).toMatchObject({
      problem: "The script uses a character that is not in this episode",
      state: "failed",
    });
  });

  it("is not saved for an episode that was deleted meanwhile", () => {
    start();
    deleteEpisode(db, episode.id);
    answer(ANSWER);
    expect(chat.state()).toMatchObject({
      problem: "This episode no longer exists",
      state: "failed",
    });
  });
});

describe("the places of a script", () => {
  const names = () => listPlaces(db).map(({ name }) => name);
  const later = (place: string, places: unknown[] = []) => ({
    ...ANSWER,
    places,
    scenes: [{ place, shots: [shot("narrator", "...")], time: "noon" }],
  });

  beforeEach(() => {
    start();
    answer(ANSWER);
  });

  it("enter the library only when the user approves the script", () => {
    expect(names()).toEqual([]);
    approveEpisodeScript(db, episode.id, savedScript().id);
    expect(names()).toEqual(["bakery", "street"]);
    const ids = listPlaces(db).map(({ id }) => id);
    expect(savedScript().places.map(({ placeId }) => placeId)).toEqual(ids);
    expect(listEpisodePlaces(db, episode.id).map(({ id }) => id)).toEqual(ids);
    expect(ids.map((id) => listProjectsOfPlace(db, id))).toEqual([
      [story.projectId],
      [story.projectId],
    ]);
  });

  it("are offered to Gemini by key afterwards, and are not added again", () => {
    approveEpisodeScript(db, episode.id, savedScript().id);
    changeScript({ chat, db }, episode.id, "Make it sad");
    expect(lastPrompt()).toContain("p1: bakery\n  A small bakery with one window");
    expect(lastPrompt()).toContain('"places":[]');
    expect(lastPrompt()).toContain('"place":"p2"');

    answer(later("p1"));
    expect(savedScript().places).toMatchObject([
      { description: "A small bakery with one window", name: "bakery" },
    ]);
    // Gemini lists a place that exists again, with other words.
    changeScript({ chat, db }, episode.id, "Make it sad");
    answer(later("street", [{ description: "Another street", name: "street" }]));
    expect(savedScript().places).toMatchObject([{ description: "A narrow street" }]);
    approveEpisodeScript(db, episode.id, savedScript().id);
    expect(names()).toEqual(["bakery", "street"]);
  });

  it("can change from a place that exists, also when that one is not in the script", () => {
    approveEpisodeScript(db, episode.id, savedScript().id);
    const [bakery] = listPlaces(db);
    const burnt = { changedFrom: "p1", description: "Burnt black", name: "burnt bakery" };
    start();
    answer(later("burnt bakery", [burnt]));
    const input = { description: "A small bakery", id: bakery?.id, name: "old bakery" };
    expect(runCommand({ db }, "places.update", input)).toMatchObject({ ok: true });
    expect(savedScript().places.map(({ changedFrom, name }) => [name, changedFrom])).toEqual([
      ["old bakery", null],
      ["burnt bakery", "old bakery"],
    ]);
    approveEpisodeScript(db, episode.id, savedScript().id);
    expect(listPlaces(db).at(-1)).toMatchObject({
      changedFromId: bakery?.id,
      name: "burnt bakery",
    });
  });

  it("get a number when another story has a place with that name", () => {
    insertPlace(db, { changedFromId: null, description: "Another one", name: "bakery" });
    approveEpisodeScript(db, episode.id, savedScript().id);
    expect(names()).toEqual(["bakery", "bakery 2", "street"]);
    expect(savedScript().scenes.map(({ place }) => place)).toEqual(["bakery 2", "street"]);
  });

  it("stay the same when an agent saves what it read", () => {
    approveEpisodeScript(db, episode.id, savedScript().id);
    const { places, scenes, ...rest } = savedScript();
    const script = { ...rest, places, scenes };
    const input = { episodeId: episode.id, idea: "A letter", language: "en", script };
    expect(runCommand({ db }, "scripts.save", input)).toMatchObject({ ok: true });
    expect(savedScript().places.map(({ placeId }) => placeId)).toEqual(
      places.map(({ placeId }) => placeId),
    );
  });

  it("cannot be used when a new one has no description, or when one was taken out meanwhile", () => {
    approveEpisodeScript(db, episode.id, savedScript().id);
    start();
    answer(later("yard", [{ name: "yard" }]));
    expect(chat.state()).toMatchObject({
      problem: 'The script cannot be used. The new place "yard" has no description',
    });
    const second = insertEpisode(db, story.id);
    startScript({ chat, db }, second.id, WISH);
    chooseEpisodePlaces(db, second.id, []);
    reply(later("p1"));
    expect(chat.state()).toMatchObject({
      problem: "The script uses a place that is not in this episode",
    });
  });
});

describe("the check of a script", () => {
  const CHECKED = { ...ANSWER, hook: "بهتر" };

  it("goes to the chat of the script, and its version replaces the first", () => {
    start();
    reply(ANSWER);
    expect(savedScript().hook).toBe(ANSWER.hook);
    expect(chat.state()).toMatchObject({ isChecking: true, state: "working" });
    expect(orders.at(-1)).toMatchObject({ chat: CHAT, type: "chatStart" });
    expect(lastPrompt()).toContain("Check the script that you just wrote");
    reply(CHECKED);
    expect(chat.state()).toMatchObject({ state: "done" });
    expect(savedScript()).toMatchObject({ approvedAt: null, hook: CHECKED.hook });
    expect(orders).toHaveLength(2);
  });

  it("knows what the user asked to change", () => {
    start();
    answer(ANSWER);
    expect(changeScript({ chat, db }, episode.id, "Make it sad")).toEqual({ ok: true });
    reply(ANSWER);
    expect(lastPrompt()).toContain("they win over the checks:\nMake it sad");
  });

  it("keeps the first version and says so when it cannot be used", () => {
    start();
    reply(ANSWER);
    reply({});
    const state = chat.state();
    expect(state.state === "failed" && state.problem).toContain(
      "The script is saved, but it was not checked. ",
    );
    expect(savedScript().hook).toBe(ANSWER.hook);
  });

  it("keeps the first version when the user stops it", () => {
    start();
    reply(ANSWER);
    chat.stop();
    reply(CHECKED);
    expect(chat.state()).toEqual({ state: "idle" });
    expect(savedScript().hook).toBe(ANSWER.hook);
  });

  it("is not used when Gemini answered it in a new chat", () => {
    start();
    reply(ANSWER);
    reply(CHECKED, geminiChatPathSchema.parse("/app/ffff"));
    expect(chat.state()).toMatchObject({ state: "failed" });
    expect(savedScript().hook).toBe(ANSWER.hook);
  });

  it("is not asked for a script that cannot be used", () => {
    start();
    reply({});
    expect(orders).toHaveLength(1);
  });
});

describe("script commands", () => {
  const save = (speaker: string | null) => {
    const { scenes: _scenes, ...rest } = ANSWER;
    const scene = { place: "bakery", time: "dawn" };
    const shots = [
      { ...shot("", ""), characters: [mina.id], lines: [{ speaker, style: "calm", text: "Hi" }] },
    ];
    const script = { ...rest, scenes: [{ ...scene, shots }] };
    const input = { idea: "A letter", language: "en", script, episodeId: episode.id };
    return runCommand({ db }, "scripts.save", input);
  };

  it("let an agent write a script that still waits for the user", () => {
    expect(save(null)).toMatchObject({ ok: true, value: { script: { approvedAt: null } } });
    expect(runCommand({ db }, "scripts.get", { episodeId: episode.id })).toMatchObject({
      ok: true,
      value: { idea: "A letter", language: "en" },
    });
  });

  it("refuse a character that the episode did not choose", () => {
    const other = insertCharacter(db, TEXT, LOOK);
    expect(save(other.id)).toMatchObject({ ok: false });
    expect(findScript(db, episode.id)).toBeUndefined();
  });

  it("keep a character that is in the script, also after the story is gone", () => {
    save(mina.id);
    const choice = { characterIds: [], id: episode.id };
    expect(runCommand({ db }, "episodes.chooseCharacters", choice)).toEqual({
      ok: false,
      problem: "مینا is in the script of this episode. Take them out of the script first",
    });
    expect(runCommand({ db }, "characters.delete", { id: mina.id })).toMatchObject({ ok: false });
    expect(runCommand({ db }, "stories.delete", { id: story.id })).toMatchObject({ ok: true });
    expect(findScript(db, episode.id)).toBeUndefined();
    expect(findCharacter(db, mina.id)).toBeDefined();
    expect(runCommand({ db }, "characters.delete", { id: mina.id })).toMatchObject({ ok: true });
  });
});
