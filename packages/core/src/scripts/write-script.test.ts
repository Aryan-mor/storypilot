import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { insertLook, listLooks, listStoryLooks } from "@packages/db/characters/look-query";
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
import { episodeLooks, type Episode } from "@packages/db/episodes/table";
import { pictureNameSchema } from "@packages/db/pictures/picture-name";
import {
  insertPlace,
  listEpisodePlaces,
  listPlaces,
  listProjectsOfPlace,
} from "@packages/db/places/query";
import { insertProject } from "@packages/db/projects/query";
import { findScript } from "@packages/db/scripts/query";
import { geminiChatPathSchema } from "@packages/db/stories/google-paths";
import { findStory, insertStory, setStoryLength } from "@packages/db/stories/query";
import type { Story } from "@packages/db/stories/table";
import { createChatWriter, type ChatWriter } from "../chat/chat-writer";
import { createFakeChat, type FakeChatStart } from "../chat/fake-chat-source";
import { runCommand } from "../commands";
import { spokenMaxSeconds } from "../stories/episode-length";
import type { ScriptWish } from "./keep-script";
import { approveEpisodeScript, changeScript, startScript } from "./write-script";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");
const PICTURE = pictureNameSchema.parse("00000000-0000-4000-8000-000000000001.jpg");
const CHAT = geminiChatPathSchema.parse("/app/9b17");
const TEXT = { description: "A tall woman, 40", name: "مینا" };

const shot = (speaker: string, text: string, person = "c1") => ({
  characters: [person],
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
let mina: Character;
let starts: FakeChatStart[];
let story: Story;

const lastPrompt = (): string => starts.at(-1)?.task.prompt ?? "";

const lastChat = () => starts.at(-1)?.task.target.chat;

/** Gemini's answer to the last message. */
const reply = (value: unknown, path = CHAT): void => {
  const last = starts.at(-1);
  last?.task.target.onOpened(path);
  last?.hooks.onAnswer(JSON.stringify(value));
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
  story = insertStory(db, insertProject(db, "Shop").id, "Late letter", undefined, {
    languages: ["en", "fa"],
    originalLanguage: "fa",
  });
  episode = insertEpisode(db, story.id);
  mina = insertCharacter(db, TEXT);
  chooseCast(db, episode.id, [mina.id]);
  const fake = createFakeChat();
  starts = fake.starts;
  chat = createChatWriter({ onChange: () => undefined, source: () => fake.source });
});

afterEach(() => {
  closeDatabase(db);
});

describe("script from Gemini", () => {
  it("is saved in order with the characters of the episode, and waits for approval", () => {
    start();
    expect(lastPrompt()).toContain("c1: مینا");
    expect(lastPrompt()).toContain("Wears: the clothes that the appearance names, or else a plain");
    expect(lastPrompt()).toContain("A baker finds a letter");
    expect(lastPrompt()).toContain(
      `60 to ${String(spokenMaxSeconds(180, "question"))} seconds when spoken`,
    );
    expect(lastPrompt()).toContain("at 180 seconds or less");
    expect(lastPrompt()).toContain("short pause before and after every shot");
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
      {
        characters: [{ id: mina.id, look: null }],
        lines: [{ speaker: mina.id, style: "quiet", text: "این چیه؟" }],
      },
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
    expect(lastChat()).toBe(CHAT);
    expect(lastPrompt()).toContain("Make it sad");
    expect(lastPrompt()).toContain('"speaker":"narrator","style":"quiet","text":"بیرون رفت."');
    answer({ ...ANSWER, hook: "غم" });
    expect(savedScript()).toMatchObject({ approvedAt: null, hook: "غم" });
    expect(() => {
      approveEpisodeScript(db, episode.id, old.id);
    }).toThrow("This script was replaced");
  });

  it("shows the writer the framing, flashbacks, sounds and reused pictures that it must keep", () => {
    const styled = {
      cropX: 0.4,
      cropZoom: 1.8,
      flashbackCaption: "یک سال قبل",
      framing: "closeup",
      isFlashback: true,
      reusePictureOf: 1,
      sfx: "door",
    };
    const [bakery, street] = ANSWER.scenes;
    const scenes = [
      { ...bakery, flashbackCaption: "پیش از آن", isFlashback: true },
      { ...street, shots: [{ ...shot("narrator", "بیرون رفت."), ...styled }] },
    ];
    start();
    answer({ ...ANSWER, scenes });
    expect(changeScript({ chat, db }, episode.id, "Make it sad")).toEqual({ ok: true });
    const [, sent = ""] = /The script now:\n(.+)\n/.exec(lastPrompt()) ?? [];
    expect(JSON.parse(sent)).toMatchObject({ scenes });
    expect(sent.match(/framing|sfx|cropX/g)).toHaveLength(3);

    answer(JSON.parse(sent));
    const [first, second] = savedScript().scenes;
    expect(first).toMatchObject({ flashbackCaption: "پیش از آن", isFlashback: true });
    expect(second?.shots[0]).toMatchObject({ ...styled, reuseShotId: first?.shots[1]?.id });
  });

  it("keeps its idea and language when a new one fails", () => {
    start({ idea: "Only typed", language: "en" });
    expect(findEpisode(db, episode.id)).toMatchObject({ idea: "Only typed", language: "fa" });
    answer(ANSWER);
    start();
    answer({});
    expect(findEpisode(db, episode.id)).toMatchObject({ idea: "Only typed", language: "fa" });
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
    expect(lastChat()).toBe(CHAT);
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
    const input = { episodeId: episode.id, idea: "A letter", language: "fa", script };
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

describe("the looks of a script", () => {
  const HURT = { characterId: "c1", name: "hurt", outfit: "A green coat, one arm in a cast" };
  const withLook = (person: string, looks: unknown[] = []) => ({
    ...ANSWER,
    looks,
    scenes: [
      ANSWER.scenes[0],
      { place: "street", shots: [shot("narrator", "...", person)], time: "noon" },
    ],
  });
  const names = (id = episode.id) =>
    findScript(db, id)?.scenes.flatMap(({ shots }) =>
      shots.flatMap(({ characters }) => characters.map(({ look }) => look)),
    );
  const lookNames = () => listLooks(db, mina.id).map(({ name }) => name);

  it("enter the library with the approval, only for their story", () => {
    start();
    answer(withLook("hurt", [HURT, { ...HURT, name: "never shown" }]));
    expect(savedScript().looks).toMatchObject([{ lookId: null, name: "hurt" }]);
    expect(names()).toEqual([null, null, "hurt"]);
    expect(lookNames()).toEqual([]);

    approveEpisodeScript(db, episode.id, savedScript().id);
    expect(lookNames()).toEqual(["hurt"]);
    const [hurt] = listLooks(db, mina.id);
    expect(savedScript().looks).toMatchObject([{ lookId: hurt?.id }]);
    const other = insertStory(db, story.projectId, "Another");
    expect(listStoryLooks(db, mina.id, story.id)).toHaveLength(1);
    expect(listStoryLooks(db, mina.id, other.id)).toHaveLength(0);
    expect(runCommand({ db }, "looks.delete", { id: hurt?.id })).toMatchObject({ ok: false });

    approveEpisodeScript(db, episode.id, savedScript().id);
    expect(lookNames()).toEqual(["hurt"]);
    expect(runCommand({ db }, "stories.delete", { id: story.id })).toMatchObject({ ok: true });
    expect(lookNames()).toEqual([]);
  });

  it("stay when their story is deleted after the user shared them", () => {
    start();
    answer(withLook("hurt", [HURT]));
    approveEpisodeScript(db, episode.id, savedScript().id);
    const [hurt] = listLooks(db, mina.id);
    expect(runCommand({ db }, "looks.share", { id: hurt?.id })).toMatchObject({ ok: true });
    expect(runCommand({ db }, "stories.delete", { id: story.id })).toMatchObject({ ok: true });
    expect(lookNames()).toEqual(["hurt"]);
  });

  it("can be deleted once no script uses them, also after a shot was drawn from them", () => {
    const { id } = insertLook(db, mina.id, HURT);
    start();
    answer(withLook("c1.2"));
    db.insert(episodeLooks).values({ episodeId: episode.id, lookId: id, picture: PICTURE }).run();
    expect(runCommand({ db }, "looks.delete", { id })).toMatchObject({ ok: false });
    chat.stop();
    start();
    answer(ANSWER);
    expect(runCommand({ db }, "looks.delete", { id })).toMatchObject({ ok: true });
    expect(lookNames()).toEqual([]);
  });

  it("are offered by key, and are not added again", () => {
    insertLook(db, mina.id, HURT);
    start();
    expect(lastPrompt()).toContain("c1.2, hurt: A green coat, one arm in a cast");
    answer(withLook("c1.2"));
    expect(names()).toEqual([null, null, "hurt"]);
    const { id: _id, approvedAt: _approvedAt, ...script } = savedScript();
    const input = { episodeId: episode.id, idea: "A letter", language: "fa", script };
    expect(runCommand({ db }, "scripts.save", input)).toMatchObject({ ok: true });
    expect(names()).toEqual([null, null, "hurt"]);

    changeScript({ chat, db }, episode.id, "Make it sad");
    expect(lastPrompt()).toContain('"characters":["c1.2"]');
    expect(lastPrompt()).toContain('"looks":[]');
    answer(withLook("hurt", [{ ...HURT, outfit: "Something else" }]));
    expect(savedScript().looks).toMatchObject([{ outfit: HURT.outfit }]);
    approveEpisodeScript(db, episode.id, savedScript().id);
    expect(lookNames()).toEqual(["hurt"]);
  });

  it.each([
    ["a look that nobody has", withLook("torn"), '"torn" is not one of the characters'],
    [
      "a new look without an outfit",
      withLook("hurt", [{ ...HURT, outfit: "" }]),
      'The new look "hurt" has no outfit',
    ],
    [
      "one name for two new looks",
      withLook("hurt", [HURT, HURT]),
      '"hurt" is the name of two new looks',
    ],
    [
      "one person twice in a picture",
      {
        ...withLook("c1", [HURT]),
        scenes: [
          {
            place: "bakery",
            shots: [{ ...shot("c1", "..."), characters: ["c1", "hurt"] }],
            time: "noon",
          },
        ],
      },
      "The same character is listed twice",
    ],
  ])("cannot be used with %s", (_name, value, problem) => {
    start();
    answer(value);
    const state = chat.state();
    expect(state.state === "failed" && state.problem).toContain(problem);
  });
});

describe("the episode before", () => {
  const HURT = { characterId: "c1", name: "hurt", outfit: "One arm in a cast" };
  const BURNT = { changedFrom: "bakery", description: "Black walls", name: "burnt bakery" };
  const FIRE = {
    ...ANSWER,
    looks: [HURT],
    places: [ANSWER.places[0], BURNT],
    scenes: [
      ANSWER.scenes[0],
      { place: "burnt bakery", shots: [shot("c1", "تموم شد", "hurt")], time: "smoky noon" },
    ],
  };

  it("tells Gemini where the next one starts, once its script is approved", () => {
    const later = insertEpisode(db, story.id);
    start();
    answer(FIRE);
    startScript({ chat, db }, later.id, WISH);
    expect(lastPrompt()).not.toContain("came before this one");
    chat.stop();

    approveEpisodeScript(db, episode.id, savedScript().id);
    startScript({ chat, db }, later.id, { idea: "She rebuilds it", language: "fa" });
    const prompt = lastPrompt();
    expect(prompt).toContain("Episode 1 came before this one");
    expect(prompt).toContain(WISH.idea);
    expect(prompt).toContain("It ended in p2, smoky noon.");
    expect(prompt).toContain("Everyone's last look: c1 as c1.2.");
    expect(prompt).toContain("مینا: تموم شد");
    expect(prompt).toContain("مینا چه کند؟ (بخواند / بسوزاند)");
    expect(prompt).toContain("p2: burnt bakery (p1 after a change)");
  });

  it("does not mention a vote after a question-free episode", () => {
    const later = insertEpisode(db, story.id);
    start({ ...WISH, ending: "to_be_continued" });
    expect(lastPrompt()).toContain("it stops on a hook so the story can go on later");
    answer({ ...ANSWER, options: undefined, question: undefined });
    expect(savedScript()).toMatchObject({ ending: "to_be_continued", options: [], question: "" });
    approveEpisodeScript(db, episode.id, savedScript().id);
    startScript({ chat, db }, later.id, { idea: "She waits", language: "fa" });
    const prompt = lastPrompt();
    expect(prompt).toContain("Episode 1 came before this one");
    expect(prompt).toContain("stopped so the story can go on from there");
    expect(prompt).not.toContain("Its vote");
    expect(prompt).not.toContain("مینا چه کند؟");
  });

  it("is not sent for the first episode", () => {
    start();
    expect(lastPrompt()).not.toContain("came before this one");
  });

  it("adds video episode rules when the episode uses video", () => {
    expect(runCommand({ db }, "episodes.setVisuals", { id: episode.id, visuals: "video" })).toEqual(
      {
        ok: true,
        value: { id: episode.id, visuals: "video" },
      },
    );
    start();
    expect(lastPrompt()).toContain("Rules for video episodes:");
    expect(lastPrompt()).toContain("At most one visible speaker per talking shot");
  });
});

describe("the length of a story", () => {
  it("is asked for in a new script, a change and the check", () => {
    setStoryLength(db, story.id, { maxSeconds: 90, minSeconds: 40 });
    const spoken = `40 to ${String(spokenMaxSeconds(90, "question"))} seconds when spoken`;
    start();
    expect(lastPrompt()).toContain(spoken);
    expect(lastPrompt()).toContain("at 90 seconds or less");
    answer(ANSWER);
    expect(changeScript({ chat, db }, episode.id, "Make it sad")).toEqual({ ok: true });
    expect(lastPrompt()).toContain(spoken);
    reply(ANSWER);
    expect(lastPrompt()).toContain("Keep these length rules:");
    expect(lastPrompt()).toContain(spoken);
    expect(lastPrompt()).toContain("at 90 seconds or less");
  });
});

describe("the check of a script", () => {
  const CHECKED = { ...ANSWER, hook: "بهتر" };

  it("goes to the chat of the script, and its version replaces the first", () => {
    start();
    reply(ANSWER);
    expect(savedScript().hook).toBe(ANSWER.hook);
    expect(chat.state()).toMatchObject({ isChecking: true, state: "working" });
    expect(lastChat()).toBe(CHAT);
    expect(lastPrompt()).toContain("Check the script that you just wrote");
    reply(CHECKED);
    expect(chat.state()).toMatchObject({ state: "done" });
    expect(savedScript()).toMatchObject({ approvedAt: null, hook: CHECKED.hook });
    expect(starts).toHaveLength(2);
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
    expect(starts).toHaveLength(1);
  });
});

describe("script commands", () => {
  const save = (speaker: string | null) => {
    const { scenes: _scenes, ...rest } = ANSWER;
    const scene = { place: "bakery", time: "dawn" };
    const shots = [
      {
        ...shot("", ""),
        characters: [{ id: mina.id }],
        lines: [{ speaker, style: "calm", text: "Hi" }],
      },
    ];
    const script = { ...rest, scenes: [{ ...scene, shots }] };
    const input = { idea: "A letter", language: "fa", script, episodeId: episode.id };
    return runCommand({ db }, "scripts.save", input);
  };

  it("let an agent write a script that still waits for the user", () => {
    expect(save(null)).toMatchObject({ ok: true, value: { script: { approvedAt: null } } });
    expect(runCommand({ db }, "scripts.get", { episodeId: episode.id })).toMatchObject({
      ok: true,
      value: { idea: "A letter", language: "fa" },
    });
  });

  it("refuse a character that the episode did not choose", () => {
    const other = insertCharacter(db, TEXT);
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
