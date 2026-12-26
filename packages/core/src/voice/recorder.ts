import { randomUUID } from "node:crypto";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { saveEpisodeRecording } from "@packages/db/recordings/query";
import { recordingIdSchema } from "@packages/db/recordings/recording-file";
import type { Recording, Scene } from "@packages/voice/speak-scene";
import { mustFindEpisode } from "../episodes/must-find-episode";
import type { Problem } from "../problem";
import { runAbortable } from "../run-abortable";
import { saveRecording } from "./recording-files";
import { listVoiceParts, mustFindPart, type VoicePart } from "./voice-parts";

export type RecorderState =
  | { episodeId: EpisodeId; key: string; state: "recording"; title: string }
  | { episodeId: EpisodeId; problem: string; state: "failed" }
  | { state: "idle" };

export interface VoiceRecorder {
  /** Records one part again. Without a key, everything of the episode that is missing and ready. */
  record: (episodeId: EpisodeId, key?: string) => Problem | { ok: true };
  state: () => RecorderState;
  stop: () => void;
}

interface VoiceRecorderOptions {
  db: Database;
  /** Where the recordings are saved. */
  folder: string;
  onChange: (state: RecorderState) => void;
  speak: (scene: Scene, signal: AbortSignal) => Promise<readonly Recording[]>;
}

const BUSY = "StoryPilot is already recording. Wait, or stop it.";
const NOTHING = "Nothing can be recorded now.";
const LANGUAGE_TAGS = { en: "en-US", fa: "fa-IR" } as const;

const toScene = ({ language, lines }: VoicePart): Scene => ({
  language: language ? LANGUAGE_TAGS[language] : undefined,
  lines: lines.map(({ speaker, style, text }) => ({ speaker, style, text })),
  voices: Object.fromEntries(
    lines.flatMap(({ speaker, voice }) => (voice ? [[speaker, voice]] : [])),
  ),
});

/**
 * Records the parts of an episode one after another. Each one is saved at once, so a failure or a
 * restart loses only the part that was being recorded. It never tries again by itself.
 */
export const createVoiceRecorder = ({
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

  const findMissing = (episodeId: EpisodeId): VoicePart | undefined =>
    listVoiceParts(db, episodeId).find(
      ({ recording, waitingFor }) => recording === null && waitingFor === null,
    );

  const recordPart = async (
    episodeId: EpisodeId,
    part: VoicePart,
    signal: AbortSignal,
  ): Promise<void> => {
    const { key, title } = part;
    show({ episodeId, key, state: "recording", title });
    const recordings = await speak(toScene(part), signal);
    signal.throwIfAborted();
    const id = recordingIdSchema.parse(randomUUID());
    const files = await saveRecording(folder, id, recordings);
    signal.throwIfAborted();
    // The episode can be deleted while the service speaks.
    mustFindEpisode(db, episodeId);
    saveEpisodeRecording(db, { episodeId, files, id, key });
  };

  const recordMissing = async (episodeId: EpisodeId, signal: AbortSignal): Promise<void> => {
    for (let part = findMissing(episodeId); part; part = findMissing(episodeId)) {
      await recordPart(episodeId, part, signal);
    }
  };

  return {
    record: (episodeId, key) => {
      if (cancel) {
        return { ok: false, problem: BUSY };
      }
      const part =
        key === undefined
          ? findMissing(episodeId)
          : mustFindPart(listVoiceParts(db, episodeId), key);
      const problem = part ? part.waitingFor : NOTHING;
      if (!part || problem) {
        return { ok: false, problem: problem ?? NOTHING };
      }
      cancel = runAbortable(
        (signal) =>
          key === undefined
            ? recordMissing(episodeId, signal)
            : recordPart(episodeId, part, signal),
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
