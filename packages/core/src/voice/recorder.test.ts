import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { chooseVoice, insertCharacter } from "@packages/db/characters/query";
import type { Character } from "@packages/db/characters/table";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { chooseCast, deleteEpisode, insertEpisode } from "@packages/db/episodes/query";
import { insertProject } from "@packages/db/projects/query";
import { saveRecordingFiles } from "@packages/db/recordings/query";
import {
  approveScript,
  findScript,
  saveScript,
  type LineContent,
} from "@packages/db/scripts/query";
import { insertStory } from "@packages/db/stories/query";
import type { Recording, Scene } from "@packages/voice/speak-scene";
import type { CutRecording } from "./check-recording";
import { isPartReady } from "./part-ready";
import { createVoiceRecorder, type VoiceRecorder } from "./recorder";
import { readRecording } from "./recording-files";
import { approveRecordings, listVoiceParts } from "./voice-parts";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");
const SOUND = new Uint8Array([1, 2, 3]);

type OnRecording = (recording: Recording) => Promise<void>;

const speak =
  vi.fn<(scene: Scene, signal: AbortSignal, onRecording: OnRecording) => Promise<void>>();

const cut = vi.fn<CutRecording>();

let db: Database;
let episodeId: EpisodeId;
let folder: string;
let options: string[];
let people: Character[];
let recorder: VoiceRecorder;

/** One file for the whole part, as a service that speaks conversations sends it. */
const speakWell = (
  { lines }: Scene,
  _signal: AbortSignal,
  onRecording: OnRecording,
): Promise<void> => onRecording({ audio: SOUND, lines, mediaType: "audio/wav" });

const oneFileFor = (text: string): Recording => ({
  audio: SOUND,
  lines: [{ speaker: "", text }],
  mediaType: "audio/wav",
});

/** Speaks line by line, and fails at the line with this number. */
const failingAt =
  (number: number) =>
  async ({ lines }: Scene, _signal: AbortSignal, onRecording: OnRecording): Promise<void> => {
    for (const [index, { text }] of lines.entries()) {
      if (index + 1 === number) {
        throw new Error("No more requests");
      }
      await onRecording(oneFileFor(text));
    }
  };

/** Speaks only when the test says so. */
const speakLater = () => {
  const gate = Promise.withResolvers<null>();
  speak.mockImplementationOnce(async (scene, signal, onRecording) => {
    await gate.promise;
    await speakWell(scene, signal, onRecording);
  });
  return async (): Promise<void> => {
    gate.resolve(null);
    await gate.promise;
  };
};

const addPerson = (name: string): Character =>
  insertCharacter(db, { description: "Tall", name }, { name: "Main", outfit: "A coat" });

const line = (text: string, speaker?: Character): LineContent => ({
  speaker: speaker?.id ?? null,
  style: "calm",
  text,
});

/** Saves and approves a script with these lines in each scene. */
const writeScript = (...scenes: LineContent[][]): void => {
  saveScript(db, episodeId, {
    hook: "A letter",
    looks: [],
    options,
    places: [{ description: "A bakery", name: "bakery" }],
    question: "What now?",
    scenes: scenes.map((lines) => ({
      place: "bakery",
      shots: [{ characters: [], lines, motion: "static", picture: "A letter" }],
      time: "dawn",
    })),
  });
  const id = findScript(db, episodeId)?.id;
  if (id) {
    approveScript(db, episodeId, id);
  }
};

const parts = () => listVoiceParts(db, episodeId);
/** The parts of the scenes, without the vote card. */
const sceneParts = () => parts().slice(0, -1);
const recorded = () => sceneParts().map(({ recording }) => recording !== null);

const ended = async (): Promise<void> => {
  await vi.waitFor(() => {
    expect(recorder.state().state).not.toBe("recording");
  });
};

const recordAll = async (): Promise<void> => {
  expect(recorder.record(episodeId)).toEqual({ ok: true });
  await ended();
};

const approveAll = (): void => {
  const heard = parts().flatMap(({ key, recording }) =>
    recording ? [{ key, recordingId: recording.id }] : [],
  );
  approveRecordings(db, episodeId, heard);
};

beforeEach(async () => {
  options = ["Open it", "Burn it"];
  folder = await mkdtemp(path.join(tmpdir(), "storypilot-voice-"));
  db = openDatabase(":memory:", MIGRATIONS);
  const project = insertProject(db, "Bakery");
  const story = insertStory(db, project.id, "The letter");
  episodeId = insertEpisode(db, story.id).id;
  people = ["Mina", "Kaveh"].map(addPerson);
  for (const { id } of people) {
    chooseVoice(db, id, "Kore");
  }
  chooseCast(
    db,
    episodeId,
    people.map(({ id }) => id),
  );
  speak.mockReset().mockImplementation(speakWell);
  cut.mockReset().mockResolvedValue([]);
  recorder = createVoiceRecorder({ cut, db, folder, onChange: () => undefined, speak });
});

afterEach(async () => {
  recorder.stop();
  closeDatabase(db);
  await rm(folder, { force: true, recursive: true });
});

it("records every part with the voices of its speakers and saves the files", async () => {
  const [mina, kaveh] = people;
  writeScript([line("One"), line("Two", mina), line("Three", kaveh)]);
  await recordAll();

  expect(sceneParts().map(({ title }) => title)).toEqual(["Scene 1, part 1", "Scene 1, part 2"]);
  expect(speak.mock.calls.map(([{ voices }]) => voices)).toEqual([
    { [mina?.id ?? ""]: "Kore" },
    { [kaveh?.id ?? ""]: "Kore" },
    {},
  ]);
  const file = parts()[0]?.recording?.files[0];
  expect(file).toMatchObject({ lineCount: 2, mediaType: "audio/wav" });
  expect(file && (await readRecording(folder, file.name))).toEqual(SOUND);
});

it("keeps the approved recording of a part that a new script did not change", async () => {
  writeScript([line("One")], [line("Two")]);
  await recordAll();
  approveAll();

  writeScript([line("One")], [line("Another")]);
  expect(parts()[0]?.recording?.approvedAt).toBeInstanceOf(Date);
  expect(recorded()).toEqual([true, false]);
  speak.mockClear();
  await recordAll();
  expect(speak).toHaveBeenCalledTimes(1);
});

it("records the vote card last, and again when an option changes", () => {
  writeScript([line("One")]);
  const vote = parts().at(-1);
  expect(vote).toMatchObject({ language: "en", title: "Vote" });
  expect(vote?.lines).toMatchObject([
    {
      name: null,
      text: "What now? For option one, like: Open it. For option two, comment 2: Burn it.",
    },
  ]);

  writeScript([line("One")]);
  expect(parts().at(-1)?.key).toBe(vote?.key);
  options = ["Open it", "Hide it"];
  writeScript([line("One")]);
  expect(parts().at(-1)?.key).not.toBe(vote?.key);
});

it("waits for an approved script and for a voice", () => {
  const nobody = addPerson("Sara");
  chooseCast(db, episodeId, [nobody.id]);
  writeScript([line("One", nobody)]);
  expect(parts()[0]?.waitingFor).toContain("Choose a voice for Sara");
  expect(recorder.record(episodeId, parts()[0]?.key)).toMatchObject({ ok: false });
  expect(speak).not.toHaveBeenCalled();
});

it("asks for a new recording after another voice was chosen", async () => {
  const [mina] = people;
  writeScript([line("One", mina)]);
  await recordAll();
  if (mina) {
    chooseVoice(db, mina.id, "Puck");
  }
  expect(recorded()).toEqual([false]);
});

it("pauses at a failure and keeps what is finished", async () => {
  writeScript([line("One")], [line("Two")], [line("Three")]);
  speak.mockImplementationOnce(speakWell).mockRejectedValueOnce(new Error("No more requests"));
  await recordAll();

  expect(recorder.state()).toMatchObject({ problem: "No more requests", state: "failed" });
  expect(recorded()).toEqual([true, false, false]);
  expect(speak).toHaveBeenCalledTimes(2);
});

it("keeps what arrives after a stop, because it was paid for", async () => {
  writeScript([line("One")]);
  const answer = speakLater();
  recorder.record(episodeId);
  expect(recorder.record(episodeId)).toMatchObject({ ok: false });
  recorder.stop();
  expect(speak.mock.calls[0]?.[1].aborted).toBe(true);

  await answer();
  await vi.waitFor(() => {
    expect(recorded()).toEqual([true]);
  });
  expect(recorder.state()).toEqual({ state: "idle" });
});

it("says so when the episode is deleted meanwhile", async () => {
  writeScript([line("One")]);
  const answer = speakLater();
  recorder.record(episodeId);
  deleteEpisode(db, episodeId);
  await answer();
  await ended();
  expect(recorder.state()).toMatchObject({ state: "failed" });
});

it("keeps each line that arrived and continues with the rest", async () => {
  writeScript([line("One"), line("Two"), line("Three")]);
  speak.mockImplementationOnce(failingAt(3));
  await recordAll();
  expect(parts()[0]).toMatchObject({ draftLines: 2, recording: null });

  speak.mockClear();
  await recordAll();
  expect(speak.mock.calls[0]?.[0]).toMatchObject({ lineByLine: true, lines: [{ text: "Three" }] });
  expect(parts()[0]?.draftLines).toBe(0);
  expect(parts()[0]?.recording?.files.map(({ lineCount }) => lineCount)).toEqual([1, 1, 1]);
});

it("keeps the approved recording when recording it again fails", async () => {
  writeScript([line("One"), line("Two")]);
  await recordAll();
  approveAll();
  const [before] = parts();

  speak.mockImplementationOnce(failingAt(2));
  recorder.record(episodeId, before?.key, "again");
  await ended();
  expect(parts()[0]?.recording).toEqual(before?.recording);
  expect(parts()[0]?.draftLines).toBe(1);

  speak.mockClear();
  recorder.record(episodeId, before?.key, "again");
  await ended();
  expect(speak.mock.calls[0]?.[0].lines).toHaveLength(2);
  expect(parts()[0]?.recording?.approvedAt).toBeNull();
});

it("stops when a service sends nothing, instead of asking again and again", async () => {
  writeScript([line("One")]);
  speak.mockResolvedValue();
  await recordAll();
  expect(recorder.state()).toMatchObject({ state: "failed" });
  expect(speak).toHaveBeenCalledTimes(1);
});

it("does not approve a recording that was replaced", async () => {
  writeScript([line("One")]);
  await recordAll();
  const [old] = parts();
  recorder.record(episodeId, old?.key);
  await ended();

  const recordingId = old?.recording?.id;
  expect(recordingId).toBeDefined();
  if (old && recordingId) {
    expect(() => {
      approveRecordings(db, episodeId, [{ key: old.key, recordingId }]);
    }).toThrow("replaced");
  }
  expect(parts()[0]?.recording?.approvedAt).toBeNull();
  approveAll();
  expect(parts()[0]?.recording?.approvedAt).toBeInstanceOf(Date);
});

it("marks a recording whose lines cannot be told apart, and goes on", async () => {
  writeScript([line("One"), line("Two")], [line("Three")]);
  cut.mockResolvedValueOnce(undefined);
  await recordAll();

  expect(recorded()).toEqual([true, true]);
  expect(parts()[0]?.recording?.isUnclear).toBe(true);
  expect(parts()[1]?.recording?.isUnclear).toBe(false);
  expect(cut.mock.calls[0]?.[1]).toEqual(["One", "Two"]);
  expect(() => {
    approveAll();
  }).toThrow("told apart");
});

it("keeps an approval of an unclear recording, but the part is not ready", async () => {
  writeScript([line("One"), line("Two")]);
  cut.mockRejectedValueOnce(new Error("ffmpeg could not start"));
  await recordAll();
  expect(parts()[0]?.recording?.isUnclear).toBe(false);
  approveAll();
  expect(parts().slice(0, 1).every(isPartReady)).toBe(true);

  const recording = parts()[0]?.recording;
  if (recording) {
    saveRecordingFiles(
      db,
      episodeId,
      recording.id,
      recording.files.map((file) => ({ ...file, isUnclear: true })),
    );
  }
  expect(parts()[0]?.recording?.approvedAt).toBeInstanceOf(Date);
  expect(parts().slice(0, 1).some(isPartReady)).toBe(false);
});

it("speaks a part together only when asked, and line by line again after that", async () => {
  writeScript([line("One"), line("Two")]);
  await recordAll();
  expect(speak.mock.calls[0]?.[0]).toMatchObject({ lineByLine: true });

  cut.mockResolvedValueOnce(undefined);
  recorder.record(episodeId, parts()[0]?.key, "together");
  await ended();
  expect(speak.mock.lastCall?.[0]).toMatchObject({ lineByLine: false });
  expect(parts()[0]?.recording?.isUnclear).toBe(true);

  speak.mockImplementationOnce(failingAt(0));
  recorder.record(episodeId, parts()[0]?.key, "again");
  await ended();
  expect(speak.mock.lastCall?.[0]).toMatchObject({ lineByLine: true });
  expect(parts()[0]?.recording).toMatchObject({ approvedAt: null, isUnclear: false });
  expect(parts()[0]?.recording?.files).toHaveLength(2);
});
