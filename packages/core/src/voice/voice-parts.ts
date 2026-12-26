import { listCast } from "@packages/db/characters/query";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { Language } from "@packages/db/episodes/languages";
import {
  approveEpisodeRecording,
  draftKey,
  listEpisodeRecordings,
} from "@packages/db/recordings/query";
import type { RecordingFile, RecordingId } from "@packages/db/recordings/recording-file";
import {
  findScript,
  type LineContent,
  type SavedScene,
  type Script,
} from "@packages/db/scripts/query";
import { cardNarration } from "@packages/render/card-words";
import { groupBySpeakers, MAX_CONVERSATION_SPEAKERS } from "@packages/voice/scene";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { RECORDING_REPLACED } from "../problem";
import { NARRATOR } from "../scripts/cast";
import { keyOf, SCRIPT_FIRST } from "../storyboard/storyboard";
import { storyLanguage, voteCard } from "../video/vote-card";

const UNCLEAR = "The lines in this recording cannot be told apart. Record it line by line.";
const VOTE_STYLE = "friendly and lively, inviting viewers to vote";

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

/** Lines of one scene, or the vote card, that are recorded together. */
export interface VoicePart {
  /** A new recording that does not speak every line yet. */
  draft: { files: readonly RecordingFile[]; id: RecordingId } | null;
  /** How many of the lines the draft speaks. */
  draftLines: number;
  /** The same for as long as the same words are said in the same voices. */
  key: string;
  language: Language | null;
  lines: readonly VoiceLine[];
  recording: {
    approvedAt: Date | null;
    files: readonly RecordingFile[];
    id: RecordingId;
    /** Its lines cannot be told apart, so it has to be recorded line by line. */
    isUnclear: boolean;
  } | null;
  title: string;
  /** Why it cannot be recorded or approved yet. */
  waitingFor: string | null;
}

export const countSpokenLines = (files: readonly RecordingFile[]): number =>
  files.reduce((count, { lineCount }) => count + lineCount, 0);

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

const voteLine = (script: Script, language: Language): VoiceLine => ({
  name: null,
  speaker: NARRATOR,
  style: VOTE_STYLE,
  text: cardNarration(voteCard(script), language),
  voice: null,
});

/**
 * The spoken parts of an episode in order, the vote card last. No part has more speakers than one request can speak, so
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

  const toPart = (
    title: string,
    partLanguage: Language | null,
    lines: readonly VoiceLine[],
  ): VoicePart => {
    const key = partKey(partLanguage, lines);
    const row = saved.get(key);
    const draft = saved.get(draftKey(key));
    return {
      draft: draft ? { files: draft.files, id: draft.id } : null,
      draftLines: countSpokenLines(draft?.files ?? []),
      key,
      language: partLanguage,
      lines,
      recording: row
        ? {
            approvedAt: row.approvedAt,
            files: row.files,
            id: row.id,
            isUnclear: row.files.some(({ isUnclear }) => isUnclear),
          }
        : null,
      title,
      waitingFor: partBlocker(script.approvedAt !== null, lines),
    };
  };

  const readScene = ({ shots }: SavedScene, sceneIndex: number): VoicePart[] => {
    const lines = shots.flatMap((shot) => shot.lines).map(readLine);
    const groups = groupBySpeakers(lines, MAX_CONVERSATION_SPEAKERS);
    return groups.map((group, index) => {
      const scene = `Scene ${sceneIndex + 1}`;
      const title = groups.length > 1 ? `${scene}, part ${index + 1}` : scene;
      return toPart(title, language, group);
    });
  };

  const spokenIn = storyLanguage(language, script.question);
  const vote = toPart("Vote", spokenIn, [voteLine(script, spokenIn)]);
  return [...script.scenes.flatMap(readScene), vote];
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
      if (recording.isUnclear) {
        throw new Error(UNCLEAR);
      }
      approveEpisodeRecording(db, episodeId, recordingId);
    }
  });
};
