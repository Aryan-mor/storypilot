import { listCast } from "@packages/db/characters/query";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { Language } from "@packages/db/episodes/languages";
import { approveEpisodeRecording, listEpisodeRecordings } from "@packages/db/recordings/query";
import type { RecordingFile, RecordingId } from "@packages/db/recordings/recording-file";
import { findScript, type LineContent, type SavedScene } from "@packages/db/scripts/query";
import { groupBySpeakers, MAX_CONVERSATION_SPEAKERS } from "@packages/voice/scene";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { RECORDING_REPLACED } from "../problem";
import { NARRATOR } from "../scripts/cast";
import { keyOf, SCRIPT_FIRST } from "../storyboard/storyboard";

interface VoiceLine {
  /** Empty for the narrator. */
  name: string | null;
  /** The id of the character, because two of them can have the same name. */
  speaker: string;
  style: string;
  text: string;
  /** Empty for the narrator, who has the voice that is chosen for the app. */
  voice: string | null;
}

/** Lines of one scene that are recorded together. */
export interface VoicePart {
  /** The same for as long as the same words are said in the same voices. */
  key: string;
  language: Language | null;
  lines: readonly VoiceLine[];
  recording: { approvedAt: Date | null; files: readonly RecordingFile[]; id: RecordingId } | null;
  title: string;
  /** Why it cannot be recorded or approved yet. */
  waitingFor: string | null;
}

const partKey = (language: Language | null, lines: readonly VoiceLine[]): string =>
  keyOf(
    [
      "voice",
      language ?? "",
      ...lines.flatMap(({ speaker, style, text, voice }) => [speaker, voice ?? "", style, text]),
    ],
    [],
  );

const partBlocker = (isScriptApproved: boolean, lines: readonly VoiceLine[]): string | null => {
  if (!isScriptApproved) {
    return SCRIPT_FIRST;
  }
  const mute = lines.find(({ name, voice }) => name !== null && voice === null);
  return mute ? `Choose a voice for ${mute.name} first, under Characters` : null;
};

const createLineReader = (
  db: Database,
  episodeId: EpisodeId,
): ((line: LineContent) => VoiceLine) => {
  const cast = new Map(listCast(db, episodeId).map((character) => [character.id, character]));
  return ({ speaker, style, text }) => {
    if (speaker === null) {
      return { name: null, speaker: NARRATOR, style, text, voice: null };
    }
    const character = cast.get(speaker);
    if (!character) {
      throw new Error("The script uses a character that is not in this episode");
    }
    return { name: character.name, speaker, style, text, voice: character.voice };
  };
};

/**
 * The spoken parts of an episode in order. No part has more speakers than one request can speak, so
 * the parts are the same for every service.
 */
export const listVoiceParts = (db: Database, episodeId: EpisodeId): VoicePart[] => {
  const { language } = mustFindEpisode(db, episodeId);
  const script = findScript(db, episodeId);
  if (!script) {
    return [];
  }
  const readLine = createLineReader(db, episodeId);
  const saved = new Map(listEpisodeRecordings(db, episodeId).map((row) => [row.key, row]));

  const readScene = ({ shots }: SavedScene, sceneIndex: number): VoicePart[] => {
    const lines = shots.flatMap((shot) => shot.lines).map(readLine);
    const groups = groupBySpeakers(lines, MAX_CONVERSATION_SPEAKERS);
    return groups.map((group, index) => {
      const key = partKey(language, group);
      const row = saved.get(key);
      const scene = `Scene ${sceneIndex + 1}`;
      return {
        key,
        language,
        lines: group,
        recording: row ? { approvedAt: row.approvedAt, files: row.files, id: row.id } : null,
        title: groups.length > 1 ? `${scene}, part ${index + 1}` : scene,
        waitingFor: partBlocker(script.approvedAt !== null, group),
      };
    });
  };

  return script.scenes.flatMap(readScene);
};

export const mustFindPart = (parts: readonly VoicePart[], key: string): VoicePart => {
  const part = parts.find((candidate) => candidate.key === key);
  if (!part) {
    throw new Error("The script or a voice has changed. Look at the new part first");
  }
  return part;
};

/** One recording that the user listened to. */
export interface HeardRecording {
  key: string;
  recordingId: RecordingId;
}

/**
 * Approves all of them, or none when one was replaced meanwhile. Only for the user's own click.
 * This must never become a command, because an agent could run it.
 */
export const approveRecordings = (
  db: Database,
  episodeId: EpisodeId,
  heard: readonly HeardRecording[],
): void => {
  const parts = listVoiceParts(db, episodeId);
  db.transaction(() => {
    for (const { key, recordingId } of heard) {
      const { recording, waitingFor } = mustFindPart(parts, key);
      if (waitingFor) {
        throw new Error(waitingFor);
      }
      if (recording?.id !== recordingId) {
        throw new Error(RECORDING_REPLACED);
      }
      approveEpisodeRecording(db, episodeId, recordingId);
    }
  });
};
