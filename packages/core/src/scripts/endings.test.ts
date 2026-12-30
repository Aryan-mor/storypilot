import { randomUUID } from "node:crypto";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { describeEpisode, insertEpisode } from "@packages/db/episodes/query";
import { insertProject } from "@packages/db/projects/query";
import { saveEpisodeRecording } from "@packages/db/recordings/query";
import { recordingFileSchema, recordingIdSchema } from "@packages/db/recordings/recording-file";
import { findScript, saveScript } from "@packages/db/scripts/query";
import { findScriptVersion, saveScriptVersion } from "@packages/db/scripts/version-query";
import { insertStory } from "@packages/db/stories/query";
import { runCommand } from "../commands";
import { keyOf } from "../storyboard/storyboard";
import { endingCard } from "../video/vote-card";
import { listVoiceParts } from "../voice/voice-parts";
import { WORLDS } from "../worlds/worlds";
import { describeEnding, readEnding } from "./ending";
import { keepScript } from "./keep-script";
import { writePrompt, type StoryBrief } from "./script-prompt";
import { approveEpisodeScript, approveEpisodeVersion } from "./write-script";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");

const SCENE = {
  hook: "A letter",
  looks: [],
  options: ["Open it", "Burn it"],
  places: [{ description: "A small bakery", name: "bakery" }],
  question: "What now?",
  scenes: [
    {
      place: "bakery",
      shots: [
        {
          characters: [],
          lines: [{ speaker: null, style: "calm", text: "A letter came." }],
          motion: "static" as const,
          picture: "A door",
        },
      ],
      time: "dawn",
    },
  ],
};

const BRIEF: StoryBrief = {
  cast: new Map(),
  ending: "question",
  episodeNumber: 1,
  idea: "A letter",
  language: "en",
  places: new Map(),
  title: "Letter",
  world: WORLDS.real,
};

let db: Database;
let episodeId: EpisodeId;
let storyId: ReturnType<typeof insertStory>["id"];

beforeEach(() => {
  db = openDatabase(":memory:", MIGRATIONS);
  const project = insertProject(db, "Bakery");
  storyId = insertStory(db, project.id, "The letter").id;
  episodeId = insertEpisode(db, storyId).id;
  describeEpisode(db, episodeId, { idea: "A letter", language: "en" });
});

afterEach(() => {
  closeDatabase(db);
});

const saveQuestion = (): void => {
  keepScript(db, episodeId, { idea: "A letter", language: "en" }, SCENE);
};

it("keeps a script without an ending as a question", () => {
  saveQuestion();
  expect(findScript(db, episodeId)).toMatchObject({
    ending: "question",
    options: ["Open it", "Burn it"],
    question: "What now?",
  });
});

it("saves a question-free script without a vote, in English and Persian", () => {
  expect(
    runCommand({ db }, "scripts.save", {
      episodeId,
      idea: "A letter",
      language: "en",
      script: { ...SCENE, ending: "to_be_continued", options: [], question: "" },
    }),
  ).toMatchObject({ ok: true });
  expect(findScript(db, episodeId)).toMatchObject({
    ending: "to_be_continued",
    options: [],
    question: "",
  });

  const persian = insertEpisode(db, storyId).id;
  describeEpisode(db, persian, { idea: "نامه", language: "fa" });
  expect(
    runCommand({ db }, "scripts.save", {
      episodeId: persian,
      idea: "نامه",
      language: "fa",
      script: {
        ...SCENE,
        ending: "end_of_story",
        hook: "نامه‌ای در نان",
        options: [],
        question: "",
        scenes: [
          {
            ...SCENE.scenes[0],
            shots: [
              {
                ...SCENE.scenes[0]?.shots[0],
                lines: [{ speaker: null, style: "calm", text: "نامه آمد." }],
              },
            ],
          },
        ],
      },
    }),
  ).toMatchObject({ ok: true });
  expect(findScript(db, persian)).toMatchObject({
    ending: "end_of_story",
    options: [],
    question: "",
  });
});

it("changes only the ending, keeps the script id, and withdraws approval", () => {
  saveQuestion();
  const before = findScript(db, episodeId);
  if (!before) {
    throw new Error("No script");
  }
  approveEpisodeScript(db, episodeId, before.id);
  const shotId = before.scenes[0]?.shots[0]?.id;
  if (!shotId) {
    throw new Error("No shot");
  }
  saveScriptVersion(db, episodeId, "fa", {
    hook: "یک نامه",
    lines: [
      {
        position: 0,
        shotId,
        style: "calm",
        text: "یک نامه آمد.",
      },
    ],
    options: ["بازش کن", "بسوزان"],
    question: "حالا چه؟",
  });
  approveEpisodeVersion(db, episodeId, "fa");

  expect(
    runCommand({ db }, "scripts.setEnding", { ending: "to_be_continued", episodeId }),
  ).toMatchObject({ ok: true });
  const after = findScript(db, episodeId);
  expect(after).toMatchObject({
    approvedAt: null,
    ending: "to_be_continued",
    id: before.id,
    options: [],
    question: "",
  });
  expect(findScriptVersion(db, episodeId, "fa")).toMatchObject({
    approvedAt: null,
    needsReview: true,
    options: [],
    question: "",
  });
});

it("needs a vote again after switching back to a question", () => {
  saveQuestion();
  const id = findScript(db, episodeId)?.id;
  if (!id) {
    throw new Error("No script");
  }
  approveEpisodeScript(db, episodeId, id);
  runCommand({ db }, "scripts.setEnding", { ending: "end_of_story", episodeId });
  runCommand({ db }, "scripts.setEnding", { ending: "question", episodeId });
  const script = findScript(db, episodeId);
  expect(script).toMatchObject({ ending: "question", options: [], question: "" });
  expect(() => {
    approveEpisodeScript(db, episodeId, script?.id ?? id);
  }).toThrow("2 or 3 options");
  expect(
    runCommand({ db }, "scripts.setVote", {
      episodeId,
      options: ["Open it", "Burn it"],
      question: "What now?",
    }),
  ).toMatchObject({ ok: true });
  const ready = findScript(db, episodeId);
  if (!ready) {
    throw new Error("No script");
  }
  approveEpisodeScript(db, episodeId, ready.id);
  expect(findScript(db, episodeId)?.approvedAt).not.toBeNull();
});

it("approves a question-free extra language without a vote", () => {
  keepScript(
    db,
    episodeId,
    { ending: "to_be_continued", idea: "A letter", language: "en" },
    { ...SCENE, ending: "to_be_continued", options: [], question: "" },
  );
  const script = findScript(db, episodeId);
  if (!script) {
    throw new Error("No script");
  }
  approveEpisodeScript(db, episodeId, script.id);
  const shotId = script.scenes[0]?.shots[0]?.id;
  if (!shotId) {
    throw new Error("No shot");
  }
  saveScriptVersion(db, episodeId, "fa", {
    hook: "یک نامه",
    lines: [{ position: 0, shotId, style: "calm", text: "یک نامه آمد." }],
    options: [],
    question: "",
  });
  approveEpisodeVersion(db, episodeId, "fa");
  expect(findScriptVersion(db, episodeId, "fa")?.approvedAt).not.toBeNull();
});

it("asks for a hook or a resolved end, and does not mention a vote after a question-free episode", () => {
  expect(writePrompt({ ...BRIEF, ending: "to_be_continued" }, null)).toContain(
    "it stops on a hook so the story can go on later",
  );
  expect(writePrompt({ ...BRIEF, ending: "to_be_continued" }, null)).not.toContain(
    "question is only the short question",
  );
  expect(writePrompt({ ...BRIEF, ending: "end_of_story" }, null)).toContain(
    "it brings the story to its end",
  );
  expect(writePrompt(BRIEF, null)).toContain("the viewers vote on how it goes on");

  keepScript(
    db,
    episodeId,
    { ending: "to_be_continued", idea: "A letter", language: "en" },
    { ...SCENE, ending: "to_be_continued", options: [], question: "" },
  );
  const id = findScript(db, episodeId)?.id;
  if (!id) {
    throw new Error("No script");
  }
  approveEpisodeScript(db, episodeId, id);
  const later = insertEpisode(db, storyId);
  const before = readEnding(db, later);
  if (!before) {
    throw new Error("No ending");
  }
  const text = describeEnding(new Map(), new Map(), before);
  expect(text).toContain("stopped so the story can go on from there");
  expect(text).not.toContain("Its vote");
  expect(text.toLowerCase()).not.toContain("vote");
});

it("keeps question recording keys and speaks the continuation invitation", () => {
  saveQuestion();
  const question = findScript(db, episodeId);
  if (!question) {
    throw new Error("No script");
  }
  approveEpisodeScript(db, episodeId, question.id);
  const vote = listVoiceParts(db, episodeId).at(-1);
  expect(vote?.title).toBe("Vote");
  const spoken = vote?.lines[0]?.text ?? "";
  expect(spoken).toContain("Comment a number to vote.");
  expect(spoken.toLowerCase()).not.toContain("like");
  expect(endingCard(question, "en")).toMatchObject({ question: "What now?" });
  expect(vote?.key).toBe(
    keyOf(
      ["voice", "en", "narrator", "", "friendly and lively, inviting viewers to vote", spoken],
      [],
    ),
  );

  runCommand({ db }, "scripts.setEnding", { ending: "to_be_continued", episodeId });
  const paused = findScript(db, episodeId);
  if (!paused) {
    throw new Error("No script");
  }
  approveEpisodeScript(db, episodeId, paused.id);
  const continued = listVoiceParts(db, episodeId).at(-1);
  expect(continued?.title).toBe("To be continued");
  expect(continued?.lines[0]?.text).toBe("To be continued. For the next episode, comment MORE.");
  expect(continued?.lines[0]?.text.toLowerCase()).not.toContain("like");
  expect(continued?.lines[0]?.text.toLowerCase()).not.toContain("vote");
  expect(endingCard(paused, "en")).toMatchObject({
    invite: { word: "MORE" },
    title: "To be continued",
  });

  const oldKey = keyOf(["voice", "en", "narrator", "", "calm and clear", "To be continued"], []);
  const id = recordingIdSchema.parse(randomUUID());
  saveEpisodeRecording(db, {
    episodeId,
    files: [
      recordingFileSchema.parse({
        lineCount: 1,
        mediaType: "audio/wav",
        name: `${id}-1.wav`,
      }),
    ],
    id,
    key: oldKey,
  });
  expect(listVoiceParts(db, episodeId).at(-1)?.recording).toBeNull();
  expect(continued?.key).not.toBe(oldKey);

  describeEpisode(db, episodeId, { idea: "نامه", language: "fa" });
  saveScript(db, episodeId, {
    ending: "to_be_continued",
    hook: "نامه‌ای در نان",
    looks: [],
    options: [],
    places: [{ description: "A small bakery", name: "bakery" }],
    question: "",
    scenes: SCENE.scenes,
  });
  const persian = findScript(db, episodeId);
  if (!persian) {
    throw new Error("No script");
  }
  approveEpisodeScript(db, episodeId, persian.id);
  expect(listVoiceParts(db, episodeId).at(-1)?.lines[0]?.text).toBe(
    "ادامه دارد. برای قسمت بعد کامنت کن: ادامه.",
  );
  const oldPersian = keyOf(["voice", "fa", "narrator", "", "calm and clear", "ادامه دارد"], []);
  const persianId = recordingIdSchema.parse(randomUUID());
  saveEpisodeRecording(db, {
    episodeId,
    files: [
      recordingFileSchema.parse({
        lineCount: 1,
        mediaType: "audio/wav",
        name: `${persianId}-1.wav`,
      }),
    ],
    id: persianId,
    key: oldPersian,
  });
  expect(listVoiceParts(db, episodeId).at(-1)?.recording).toBeNull();
  expect(listVoiceParts(db, episodeId).at(-1)?.key).not.toBe(oldPersian);

  saveScript(db, episodeId, {
    ending: "end_of_story",
    hook: "نامه‌ای در نان",
    looks: [],
    options: [],
    places: [{ description: "A small bakery", name: "bakery" }],
    question: "",
    scenes: SCENE.scenes,
  });
  const ended = findScript(db, episodeId);
  if (!ended) {
    throw new Error("No script");
  }
  approveEpisodeScript(db, episodeId, ended.id);
  expect(listVoiceParts(db, episodeId).at(-1)?.lines[0]?.text).toBe("پایان");
  expect(endingCard(ended, "fa")).toEqual({ title: "پایان" });
});

it("lets a mixed story use a question, then to be continued, then the end", () => {
  saveQuestion();
  const first = findScript(db, episodeId);
  if (!first) {
    throw new Error("No script");
  }
  approveEpisodeScript(db, episodeId, first.id);

  const second = insertEpisode(db, storyId).id;
  describeEpisode(db, second, { idea: "She waits", language: "en" });
  keepScript(
    db,
    second,
    { ending: "to_be_continued", idea: "She waits", language: "en" },
    { ...SCENE, ending: "to_be_continued", hook: "Still waiting", options: [], question: "" },
  );
  const paused = findScript(db, second);
  if (!paused) {
    throw new Error("No script");
  }
  approveEpisodeScript(db, second, paused.id);

  const third = insertEpisode(db, storyId);
  const before = readEnding(db, third);
  if (!before) {
    throw new Error("No ending");
  }
  expect(describeEnding(new Map(), new Map(), before)).not.toContain("Its vote");

  keepScript(
    db,
    third.id,
    { ending: "end_of_story", idea: "She answers", language: "en" },
    { ...SCENE, ending: "end_of_story", hook: "Answered", options: [], question: "" },
  );
  const last = findScript(db, third.id);
  if (!last) {
    throw new Error("No script");
  }
  approveEpisodeScript(db, third.id, last.id);
  expect(findScript(db, episodeId)?.ending).toBe("question");
  expect(findScript(db, second)?.ending).toBe("to_be_continued");
  expect(findScript(db, third.id)?.ending).toBe("end_of_story");
});

it("returns the ending with the extra-language version", () => {
  keepScript(
    db,
    episodeId,
    { ending: "end_of_story", idea: "A letter", language: "en" },
    { ...SCENE, ending: "end_of_story", options: [], question: "" },
  );
  const script = findScript(db, episodeId);
  const shotId = script?.scenes[0]?.shots[0]?.id;
  if (!shotId) {
    throw new Error("No shot");
  }
  saveScriptVersion(db, episodeId, "fa", {
    hook: "یک نامه",
    lines: [{ position: 0, shotId, style: "calm", text: "یک نامه آمد." }],
    options: [],
    question: "",
  });
  expect(runCommand({ db }, "scripts.getVersion", { episodeId, language: "fa" })).toMatchObject({
    ok: true,
    value: { ending: "end_of_story", question: "" },
  });
});
