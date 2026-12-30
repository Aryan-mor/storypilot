import { randomUUID } from "node:crypto";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { z } from "zod";
import { characterIdSchema } from "@packages/db/characters/character-id";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { describeEpisode, insertEpisode } from "@packages/db/episodes/query";
import { pictureNameSchema } from "@packages/db/pictures/picture-name";
import { insertProject } from "@packages/db/projects/query";
import { approveEpisodeRecording, saveEpisodeRecording } from "@packages/db/recordings/query";
import { recordingFileSchema, recordingIdSchema } from "@packages/db/recordings/recording-file";
import { findScript } from "@packages/db/scripts/query";
import { saveScriptVersion } from "@packages/db/scripts/version-query";
import { DEFAULT_FOLLOW_TEXTS } from "@packages/db/stories/follow-text";
import { insertStory } from "@packages/db/stories/query";
import type { StoryId } from "@packages/db/stories/story-id";
import { listEpisodePictures } from "@packages/db/storyboard/query";
import { runCommand } from "../commands";
import { approvePictures, keepDrawing, listDrawable } from "../storyboard/storyboard";
import { collectReel } from "../video/collect-reel";
import { endingCard } from "../video/vote-card";
import { listVoiceParts } from "../voice/voice-parts";
import { WORLDS } from "../worlds/worlds";
import { keepScript } from "./keep-script";
import { changePrompt, writePrompt, type StoryBrief } from "./script-prompt";
import { createScriptSchema } from "./script-schema";
import { findSpokenScript } from "./spoken-script";
import { approveEpisodeScript, approveEpisodeVersion } from "./write-script";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");

const SCENE = {
  hook: "A letter",
  looks: [],
  options: [] as string[],
  places: [{ description: "A small bakery", name: "bakery" }],
  question: "",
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
  ending: "to_be_continued",
  episodeNumber: 1,
  idea: "A letter",
  language: "en",
  maxSeconds: 180,
  minSeconds: 60,
  places: new Map(),
  title: "Letter",
  world: WORLDS.real,
};

const schema = createScriptSchema({
  character: characterIdSchema,
  person: z.object({ id: characterIdSchema, look: z.string().nullable().default(null) }),
  speaker: characterIdSchema.nullable(),
});

let db: Database;
let episodeId: EpisodeId;
let storyId: StoryId;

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

const writeContinued = (teaser = "What does Olivia do?"): void => {
  keepScript(
    db,
    episodeId,
    { ending: "to_be_continued", idea: "A letter", language: "en" },
    { ...SCENE, ending: "to_be_continued", teaser },
  );
};

const approveContinued = (): void => {
  const id = findScript(db, episodeId)?.id;
  if (!id) {
    throw new Error("No script");
  }
  approveEpisodeScript(db, episodeId, id);
};

const drawAndApprove = (): void => {
  for (const kind of ["place", "shot"] as const) {
    for (const item of listDrawable(db, episodeId)) {
      if (item.kind !== kind || !item.drawing) {
        continue;
      }
      const picture = pictureNameSchema.parse(`${randomUUID()}.png`);
      keepDrawing(db, episodeId, item.drawing, picture);
      approvePictures(db, episodeId, [{ itemId: item.id, picture }]);
    }
  }
};

const recordAndApprove = (): void => {
  for (const part of listVoiceParts(db, episodeId)) {
    const id = recordingIdSchema.parse(randomUUID());
    const file = recordingFileSchema.parse({
      lineCount: part.lines.length,
      mediaType: "audio/wav",
      name: `${id}-1.wav`,
    });
    saveEpisodeRecording(db, { episodeId, files: [file], id, key: part.key });
    approveEpisodeRecording(db, episodeId, id);
  }
};

it("keeps a teaser only on a to-be-continued script", () => {
  expect(
    schema.parse({ ...SCENE, ending: "to_be_continued", teaser: "What does Olivia do?" }),
  ).toMatchObject({ teaser: "What does Olivia do?" });
  expect(
    schema.parse({
      ...SCENE,
      ending: "question",
      options: ["Open it", "Burn it"],
      question: "What now?",
      teaser: "Nope?",
    }),
  ).toMatchObject({ teaser: "" });
  expect(schema.parse({ ...SCENE, ending: "end_of_story", teaser: "Nope?" })).toMatchObject({
    teaser: "",
  });
});

it("asks for a teaser only when the episode is to be continued", () => {
  const prompt = writePrompt(BRIEF, null);
  expect(prompt).toContain("ending with a question mark");
  expect(prompt).toContain("Do not write a follow invite");
  expect(prompt).toContain('"teaser": "..."');
  expect(
    changePrompt(BRIEF, { ...SCENE, ending: "to_be_continued", teaser: "What now?" }, "Shorter"),
  ).toContain('"teaser":"What now?"');
});

it("reads and writes the follow texts of a story, with defaults", () => {
  expect(runCommand({ db }, "stories.getFollowTexts", { storyId })).toMatchObject({
    ok: true,
    value: DEFAULT_FOLLOW_TEXTS,
  });
  expect(
    runCommand({ db }, "stories.setFollowText", {
      language: "en",
      storyId,
      text: "Follow for the next part.",
    }),
  ).toMatchObject({
    ok: true,
    value: { en: "Follow for the next part.", fa: DEFAULT_FOLLOW_TEXTS.fa },
  });
});

it("returns the teaser from scripts.get and scripts.getVersion", () => {
  writeContinued();
  expect(runCommand({ db }, "scripts.get", { episodeId })).toMatchObject({
    ok: true,
    value: { script: { teaser: "What does Olivia do?" } },
  });
  approveContinued();
  const shotId = findScript(db, episodeId)?.scenes[0]?.shots[0]?.id;
  if (!shotId) {
    throw new Error("No shot");
  }
  saveScriptVersion(db, episodeId, "fa", {
    hook: "یک نامه",
    lines: [{ position: 0, shotId, style: "calm", text: "یک نامه آمد." }],
    options: [],
    question: "",
    teaser: "ببینیم اولیویا چی کار می‌کنه؟",
  });
  expect(runCommand({ db }, "scripts.getVersion", { episodeId, language: "fa" })).toMatchObject({
    ok: true,
    value: { teaser: "ببینیم اولیویا چی کار می‌کنه؟" },
  });
  expect(findSpokenScript(db, episodeId, "fa")?.teaser).toBe("ببینیم اولیویا چی کار می‌کنه؟");
});

it("sets the closing teaser without changing shot ids, line ids or pictures", () => {
  writeContinued("");
  approveContinued();
  drawAndApprove();
  const before = findScript(db, episodeId);
  const pictures = listEpisodePictures(db, episodeId);
  const shotId = before?.scenes[0]?.shots[0]?.id;
  if (!before || !shotId) {
    throw new Error("No script");
  }
  expect(
    runCommand({ db }, "scripts.setClosing", { episodeId, teaser: "What does Olivia do?" }),
  ).toMatchObject({ ok: true });
  const after = findScript(db, episodeId);
  expect(after).toMatchObject({
    approvedAt: null,
    id: before.id,
    teaser: "What does Olivia do?",
  });
  expect(after?.scenes[0]?.shots[0]?.id).toBe(shotId);
  expect(after?.scenes[0]?.shots[0]?.lines[0]?.text).toBe("A letter came.");
  expect(listEpisodePictures(db, episodeId)).toEqual(pictures);
  expect(
    listDrawable(db, episodeId).find(({ kind }) => kind === "shot")?.approvedAt,
  ).toBeInstanceOf(Date);
});

it("keeps approved shot pictures when a whole script is saved with a teaser", () => {
  writeContinued("");
  approveContinued();
  drawAndApprove();
  const shot = listDrawable(db, episodeId).find(({ kind }) => kind === "shot");
  expect(
    runCommand({ db }, "scripts.save", {
      episodeId,
      idea: "A letter",
      language: "en",
      script: { ...SCENE, ending: "to_be_continued", teaser: "What does Olivia do?" },
    }),
  ).toMatchObject({ ok: true });
  expect(listDrawable(db, episodeId).find(({ kind }) => kind === "shot")).toMatchObject({
    approvedAt: shot?.approvedAt,
    picture: shot?.picture,
  });
});

it("does not delete pictures when the follow text changes", () => {
  writeContinued();
  approveContinued();
  drawAndApprove();
  const pictures = listEpisodePictures(db, episodeId);
  runCommand({ db }, "stories.setFollowText", {
    language: "en",
    storyId,
    text: "Follow for more.",
  });
  expect(listEpisodePictures(db, episodeId)).toEqual(pictures);
});

it("speaks the teaser and the follow invite, and falls back to the title", () => {
  writeContinued("");
  approveContinued();
  expect(listVoiceParts(db, episodeId).at(-1)?.lines[0]?.text).toBe("To be continued");
  runCommand({ db }, "scripts.setClosing", { episodeId, teaser: "What does Olivia do?" });
  approveContinued();
  expect(listVoiceParts(db, episodeId).at(-1)?.lines[0]?.text).toBe(
    `What does Olivia do? ${DEFAULT_FOLLOW_TEXTS.en}`,
  );
  const before = listVoiceParts(db, episodeId).at(-1)?.key;
  runCommand({ db }, "stories.setFollowText", {
    language: "en",
    storyId,
    text: "Follow for more.",
  });
  expect(listVoiceParts(db, episodeId).at(-1)?.key).not.toBe(before);
  expect(listVoiceParts(db, episodeId).at(-1)?.lines[0]?.text).toBe(
    "What does Olivia do? Follow for more.",
  );
});

it("uses the extra-language teaser and that language's follow invite", () => {
  writeContinued();
  approveContinued();
  const shotId = findScript(db, episodeId)?.scenes[0]?.shots[0]?.id;
  if (!shotId) {
    throw new Error("No shot");
  }
  saveScriptVersion(db, episodeId, "fa", {
    hook: "یک نامه",
    lines: [{ position: 0, shotId, style: "calm", text: "یک نامه آمد." }],
    options: [],
    question: "",
    teaser: "ببینیم اولیویا چی کار می‌کنه؟",
  });
  approveEpisodeVersion(db, episodeId, "fa");
  expect(listVoiceParts(db, episodeId, "fa").at(-1)?.lines[0]?.text).toBe(
    `ببینیم اولیویا چی کار می‌کنه؟ ${DEFAULT_FOLLOW_TEXTS.fa}`,
  );
});

it("puts the follow invite on the continuation card and leaves the other endings alone", () => {
  writeContinued();
  const continued = findScript(db, episodeId);
  if (!continued) {
    throw new Error("No script");
  }
  expect(endingCard(continued, "en", DEFAULT_FOLLOW_TEXTS.en)).toEqual({
    follow: DEFAULT_FOLLOW_TEXTS.en,
    title: "To be continued",
  });
  keepScript(
    db,
    episodeId,
    { ending: "end_of_story", idea: "A letter", language: "en" },
    { ...SCENE, ending: "end_of_story" },
  );
  const ended = findScript(db, episodeId);
  if (!ended) {
    throw new Error("No script");
  }
  expect(endingCard(ended, "en")).toEqual({ title: "The End" });
  approveContinued();
  expect(listVoiceParts(db, episodeId).at(-1)?.lines[0]?.text).toBe("The End");
});

it("changes the video key when the follow text changes, and leaves the old recording behind", () => {
  writeContinued();
  approveContinued();
  drawAndApprove();
  recordAndApprove();
  const before = collectReel(db, episodeId, "pictures").ready;
  if (!before) {
    throw new Error("The reel is not ready");
  }
  expect(before.reel.cardLead).toBe(1);
  expect("follow" in before.reel.card ? before.reel.card.follow : "").toBe(DEFAULT_FOLLOW_TEXTS.en);
  runCommand({ db }, "stories.setFollowText", {
    language: "en",
    storyId,
    text: "Follow for more.",
  });
  expect(collectReel(db, episodeId, "pictures").ready).toBeNull();
  recordAndApprove();
  const after = collectReel(db, episodeId, "pictures").ready;
  if (!after) {
    throw new Error("The reel is not ready");
  }
  expect(after.key).not.toBe(before.key);
  expect("follow" in after.reel.card ? after.reel.card.follow : "").toBe("Follow for more.");
});
