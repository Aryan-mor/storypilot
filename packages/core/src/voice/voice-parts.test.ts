import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { chooseVoice, insertCharacter } from "@packages/db/characters/query";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { chooseCast, describeEpisode, insertEpisode } from "@packages/db/episodes/query";
import { insertProject } from "@packages/db/projects/query";
import { approveEpisodeRecording, saveEpisodeRecording } from "@packages/db/recordings/query";
import { recordingFileSchema, recordingIdSchema } from "@packages/db/recordings/recording-file";
import { approveScript, findScript, saveScript } from "@packages/db/scripts/query";
import { saveScriptVersion } from "@packages/db/scripts/version-query";
import { insertStory } from "@packages/db/stories/query";
import { listVoiceParts } from "./voice-parts";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");

const keyOf = (words: readonly string[]): string =>
  createHash("sha256")
    .update(JSON.stringify([words, []]))
    .digest("hex");

let db: Database;

beforeEach(() => {
  db = openDatabase(":memory:", MIGRATIONS);
});

afterEach(() => {
  closeDatabase(db);
});

const episodeWith = (language: "en" | "fa" | null, question: string): EpisodeId => {
  const project = insertProject(db, "Shop");
  const story = insertStory(db, project.id, "Letter");
  const episode = insertEpisode(db, story.id);
  const mina = insertCharacter(db, { description: "Tall", name: "Mina" });
  chooseCast(db, episode.id, [mina.id]);
  chooseVoice(db, mina.id, "Kore");
  if (language) {
    describeEpisode(db, episode.id, { idea: "A letter", language });
  } else {
    describeEpisode(db, episode.id, { idea: "A letter", language: null });
  }
  saveScript(db, episode.id, {
    hook: "A letter",
    looks: [],
    options: ["Open", "Burn"],
    places: [{ description: "Small", name: "bakery" }],
    question,
    scenes: [
      {
        place: "bakery",
        shots: [
          {
            characters: [{ id: mina.id, look: null }],
            lines: [{ speaker: mina.id, style: "calm", text: "Hi" }],
            motion: "static",
            picture: "Mina reads",
          },
        ],
        time: "dawn",
      },
    ],
  });
  const script = findScript(db, episode.id);
  if (script) {
    approveScript(db, episode.id, script.id);
  }
  return episode.id;
};

it.each([
  [null, "What now?", "en"],
  [null, "مینا چی کار کنه؟", "en"],
  ["en", "What now?", "en"],
  ["fa", "مینا چی کار کنه؟", "fa"],
] as const)("keeps source recording keys for language %s", (language, question, spoken) => {
  const episodeId = episodeWith(language, question);
  const parts = listVoiceParts(db, episodeId);
  const scene = parts[0];
  const vote = parts[1];
  const mina = scene?.lines[0];
  expect(scene?.key).toBe(
    keyOf(["voice", language ?? "", mina?.speaker ?? "", "Kore", "calm", "Hi"]),
  );
  expect(vote?.key).toBe(
    keyOf([
      "voice",
      spoken,
      "narrator",
      "",
      "friendly and lively, inviting viewers to vote",
      vote?.lines[0]?.text ?? "",
    ]),
  );
  const id = recordingIdSchema.parse(randomUUID());
  const file = recordingFileSchema.parse({
    lineCount: 1,
    mediaType: "audio/wav",
    name: `${id}-1.wav`,
  });
  if (!scene) {
    throw new Error("No scene");
  }
  saveEpisodeRecording(db, { episodeId, files: [file], id, key: scene.key });
  approveEpisodeRecording(db, episodeId, id);
  const recorded = listVoiceParts(db, episodeId)[0]?.recording;
  expect(recorded?.id).toBe(id);
  expect(recorded?.approvedAt).toBeInstanceOf(Date);
});

it("blocks Persian recording until the Persian narrator and character voices are chosen", () => {
  const episodeId = episodeWith("en", "What now?");
  const shot = findScript(db, episodeId)?.scenes[0]?.shots[0];
  if (!shot) {
    throw new Error("No shot");
  }
  saveScriptVersion(db, episodeId, "fa", {
    hook: "یک نامه",
    lines: [{ position: 0, shotId: shot.id, style: "calm", text: "سلام" }],
    options: ["باز کن", "بسوزان"],
    question: "حالا چه؟",
  });
  expect(listVoiceParts(db, episodeId, "fa")[0]?.waitingFor).toBe(
    "Approve the lines of this language first",
  );
});
