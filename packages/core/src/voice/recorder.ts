import { randomUUID } from "node:crypto";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { Language } from "@packages/db/episodes/languages";
import { draftKey, finishDraft, saveEpisodeRecording } from "@packages/db/recordings/query";
import { recordingIdSchema } from "@packages/db/recordings/recording-file";
import { cutRecording } from "@packages/render/clip";
import type { Recording, Scene } from "@packages/voice/speak-scene";
import { mustFindEpisode } from "../episodes/must-find-episode";
import type { Problem } from "../problem";
import { runAbortable } from "../run-abortable";
import { checkRecording, type CutRecording } from "./check-recording";
import { saveRecordingFile } from "./recording-files";
import { countSpokenLines, listVoiceParts, mustFindPart, type VoicePart } from "./voice-parts";

export type RecorderState =
  | { episodeId: EpisodeId; key: string; state: "recording"; title: string }
  | { episodeId: EpisodeId; problem: string; state: "failed" }
  | { state: "idle" };

/**
 * `continue` records what the draft of a part is missing, and `again` starts over. Both ask for one
 * line at a time, because the lines of one long recording often cannot be told apart. `together`
 * starts over with as few requests as the service allows.
 */
export const RECORD_MODES = ["again", "continue", "together"] as const;
export type RecordMode = (typeof RECORD_MODES)[number];

export interface VoiceRecorder {
  /** Records one part. Without a key, everything of the episode that is missing and ready. */
  record: (
    episodeId: EpisodeId,
    key?: string,
    mode?: RecordMode,
    language?: Language,
  ) => Problem | { ok: true };
  state: () => RecorderState;
  stop: () => void;
}

interface VoiceRecorderOptions {
  /** Tells the lines of a recording apart, with ffmpeg. */
  cut?: CutRecording;
  db: Database;
  /** Where the recordings are saved. */
  folder: string;
  onChange: (state: RecorderState) => void;
  speak: (
    scene: Scene,
    signal: AbortSignal,
    onRecording: (recording: Recording) => Promise<void>,
  ) => Promise<unknown>;
}

const BUSY = "StoryPilot is already recording. Wait, or stop it.";
const NOTHING = "Nothing can be recorded now.";
const INCOMPLETE = "The service did not send every line. Look at the part and try again.";
const LANGUAGE_TAGS = { en: "en-US", fa: "fa-IR" } as const;

const toScene = ({ language, lines }: VoicePart): Scene => ({
  language: language ? LANGUAGE_TAGS[language] : undefined,
  lines: lines.map(({ speaker, style, text }) => ({ speaker, style, text })),
  voices: Object.fromEntries(
    lines.flatMap(({ speaker, voice }) => (voice ? [[speaker, voice]] : [])),
  ),
});

/** What one request has to speak, and the draft that its files add to. */
const planRecording = (part: VoicePart, mode: RecordMode) => {
  const draft = mode === "continue" ? part.draft : null;
  const files = [...(draft?.files ?? [])];
  const lines = part.lines.slice(countSpokenLines(files));
  return {
    files,
    id: draft?.id ?? recordingIdSchema.parse(randomUUID()),
    scene: { ...toScene({ ...part, lines }), lineByLine: mode !== "together" },
  };
};

/**
 * Records the parts of an episode one after another. Each file is saved as it arrives, so a failure
 * or a restart loses at most the one that was being spoken. It never tries again by itself.
 */
export const createVoiceRecorder = ({
  cut = cutRecording,
  db,
  folder,
  onChange,
  speak,
}: VoiceRecorderOptions): VoiceRecorder => {
  let state: RecorderState = { state: "idle" };
  let cancel: (() => void) | undefined;

  const show = (next: RecorderState): void => {
    state = next;
    onChange(next);
  };

  const end = (next: RecorderState): void => {
    cancel = undefined;
    show(next);
  };

  const findMissing = (episodeId: EpisodeId, language?: Language): VoicePart | undefined =>
    listVoiceParts(db, episodeId, language).find(
      ({ recording, waitingFor }) => recording === null && waitingFor === null,
    );

  const recordPart = async (
    episodeId: EpisodeId,
    part: VoicePart,
    mode: RecordMode,
    signal: AbortSignal,
  ): Promise<void> => {
    const { key, title } = part;
    const { files, id, scene } = planRecording(part, mode);
    const isComplete = (): boolean => countSpokenLines(files) >= part.lines.length;
    const finishWhenComplete = async (): Promise<void> => {
      if (isComplete()) {
        finishDraft(db, episodeId, key);
        const texts = part.lines.map(({ text }) => text);
        await checkRecording({ cut, db, folder }, { episodeId, files, id }, texts);
      }
    };
    // Also after a stop: the file was paid for.
    const keep = async (recording: Recording): Promise<void> => {
      const file = await saveRecordingFile(folder, id, files.length + 1, recording);
      // The episode can be deleted while the service speaks.
      mustFindEpisode(db, episodeId);
      files.push(file);
      saveEpisodeRecording(db, { episodeId, files, id, key: draftKey(key) });
      await finishWhenComplete();
    };

    show({ episodeId, key, state: "recording", title });
    if (scene.lines.length === 0) {
      await finishWhenComplete();
      return;
    }
    await speak(scene, signal, keep);
    signal.throwIfAborted();
    // Without this, "Record all" would ask for the same part for ever.
    if (!isComplete()) {
      throw new Error(INCOMPLETE);
    }
  };

  const recordMissing = async (
    episodeId: EpisodeId,
    language: Language | undefined,
    signal: AbortSignal,
  ): Promise<void> => {
    for (
      let part = findMissing(episodeId, language);
      part;
      part = findMissing(episodeId, language)
    ) {
      await recordPart(episodeId, part, "continue", signal);
    }
  };

  return {
    record: (episodeId, key, mode = "again", language) => {
      if (cancel) {
        return { ok: false, problem: BUSY };
      }
      const part =
        key === undefined
          ? (findMissing(episodeId, language) ??
            // A blocked one says what is needed first.
            listVoiceParts(db, episodeId, language).find(({ recording }) => recording === null))
          : mustFindPart(listVoiceParts(db, episodeId, language), key);
      const problem = part ? part.waitingFor : NOTHING;
      if (!part || problem) {
        return { ok: false, problem: problem ?? NOTHING };
      }
      cancel = runAbortable(
        (signal) =>
          key === undefined
            ? recordMissing(episodeId, language, signal)
            : recordPart(episodeId, part, mode, signal),
        () => {
          end({ state: "idle" });
        },
        (reason) => {
          end({ episodeId, problem: reason, state: "failed" });
        },
      );
      return { ok: true };
    },
    state: () => state,
    stop: () => {
      if (cancel) {
        cancel();
        end({ state: "idle" });
      }
    },
  };
};
