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
import { isQuestionEnding } from "@packages/db/scripts/endings";
import {
  findScript,
  type LineContent,
  type SavedScene,
  type Script,
} from "@packages/db/scripts/query";
import { followTextOf } from "@packages/db/stories/follow-query";
import { findCharacterVoice, findNarratorVoice } from "@packages/db/voices/query";
import { cardNarration, endTitle } from "@packages/render/card-words";
import { groupBySpeakers, MAX_CONVERSATION_SPEAKERS } from "@packages/voice/scene";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { RECORDING_REPLACED } from "../problem";
import { NARRATOR } from "../scripts/cast";
import { findSpokenScript, sourceLanguage } from "../scripts/spoken-script";
import { keyOf, SCRIPT_FIRST } from "../storyboard/storyboard";
import { endingCard, storyLanguage, voteCard } from "../video/vote-card";

const UNCLEAR = "The lines in this recording cannot be told apart. Record it again.";
const VOTE_STYLE = "friendly and lively, inviting viewers to vote";
const END_STYLE = "calm and clear";
const VERSION_FIRST = "Approve the lines of this language first";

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
    /** Its lines cannot be told apart, so it has to be recorded again. */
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

const extraKey = (language: Language, lines: readonly VoiceLine[]): string =>
  keyOf(
    [
      "voice",
      language,
      ...lines.flatMap(({ speaker, style, text, voice }) => [speaker, voice ?? "", style, text]),
    ],
    [],
  );

const sourceBlocker = (isScriptApproved: boolean, lines: readonly VoiceLine[]): string | null => {
  if (!isScriptApproved) {
    return SCRIPT_FIRST;
  }
  const mute = lines.find(({ name, voice }) => name !== null && voice === null);
  return mute ? `Choose a voice for ${mute.name} first, under Characters` : null;
};

const extraBlocker = (
  isApproved: boolean,
  language: Language,
  narrator: string | undefined,
  lines: readonly VoiceLine[],
): string | null => {
  if (!isApproved) {
    return VERSION_FIRST;
  }
  if (!narrator) {
    return `Choose a ${language === "fa" ? "Persian" : "English"} narrator voice first`;
  }
  const mute = lines.find(({ name, voice }) => name !== null && voice === null);
  return mute
    ? `Choose a ${language === "fa" ? "Persian" : "English"} voice for ${mute.name} first`
    : null;
};

const createSourceReader = (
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

const createExtraReader = (
  db: Database,
  episodeId: EpisodeId,
  language: Language,
  narrator: string | undefined,
): ((line: LineContent) => VoiceLine) => {
  const cast = new Map(listCast(db, episodeId).map((character) => [character.id, character]));
  return ({ speaker, style, text }) => {
    if (speaker === null) {
      return { name: null, speaker: NARRATOR, style, text, voice: narrator ?? null };
    }
    const character = cast.get(speaker);
    if (!character) {
      throw new Error("The script uses a character that is not in this episode");
    }
    return {
      name: character.name,
      speaker,
      style,
      text,
      voice: findCharacterVoice(db, speaker, language) ?? null,
    };
  };
};

const voteLine = (script: Script, language: Language, voice: string | null): VoiceLine => ({
  name: null,
  speaker: NARRATOR,
  style: VOTE_STYLE,
  text: cardNarration(voteCard(script), language),
  voice,
});

const closingText = (script: Script, language: Language, follow: string): string => {
  if (script.ending !== "to_be_continued") {
    return cardNarration(endingCard(script, language), language);
  }
  const teaser = script.teaser.trim();
  if (teaser === "") {
    return endTitle("to_be_continued", language);
  }
  return `${teaser} ${follow}`;
};

const closingPart = (
  script: Script,
  language: Language,
  voice: string | null,
  follow: string,
): { line: VoiceLine; title: string } => {
  if (isQuestionEnding(script.ending)) {
    return { line: voteLine(script, language, voice), title: "Vote" };
  }
  const title = script.ending === "to_be_continued" ? "To be continued" : "The End";
  return {
    line: {
      name: null,
      speaker: NARRATOR,
      style: END_STYLE,
      text: closingText(script, language, follow),
      voice,
    },
    title,
  };
};

/**
 * The spoken parts of an episode in order, the vote card last. No part has more speakers than one request can speak, so
 * the parts are the same for every service.
 */
export const listVoiceParts = (
  db: Database,
  episodeId: EpisodeId,
  language?: Language,
): VoicePart[] => {
  const episode = mustFindEpisode(db, episodeId);
  const source = sourceLanguage(db, episodeId);
  const wanted = language ?? source;
  if (wanted !== source) {
    return listExtraParts(db, episodeId, wanted);
  }
  const script = findScript(db, episodeId);
  if (!script) {
    return [];
  }
  const readLine = createSourceReader(db, episodeId);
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
      waitingFor: sourceBlocker(script.approvedAt !== null, lines),
    };
  };

  const readScene = ({ shots }: SavedScene, sceneIndex: number): VoicePart[] => {
    const lines = shots.flatMap((shot) => shot.lines).map(readLine);
    const groups = groupBySpeakers(lines, MAX_CONVERSATION_SPEAKERS);
    return groups.map((group, index) => {
      const scene = `Scene ${sceneIndex + 1}`;
      const title = groups.length > 1 ? `${scene}, part ${index + 1}` : scene;
      return toPart(title, episode.language, group);
    });
  };

  const spokenIn = storyLanguage(
    episode.language,
    script.question !== "" ? script.question : script.hook,
  );
  const closing = closingPart(script, spokenIn, null, followTextOf(db, episode.storyId, spokenIn));
  const vote = toPart(closing.title, spokenIn, [closing.line]);
  return [...script.scenes.flatMap(readScene), vote];
};

const listExtraParts = (db: Database, episodeId: EpisodeId, language: Language): VoicePart[] => {
  const script = findSpokenScript(db, episodeId, language);
  if (!script) {
    return [];
  }
  const narrator = findNarratorVoice(db, language);
  const readLine = createExtraReader(db, episodeId, language, narrator);
  const saved = new Map(listEpisodeRecordings(db, episodeId).map((row) => [row.key, row]));

  const toPart = (title: string, lines: readonly VoiceLine[]): VoicePart => {
    const key = extraKey(language, lines);
    const row = saved.get(key);
    const draft = saved.get(draftKey(key));
    return {
      draft: draft ? { files: draft.files, id: draft.id } : null,
      draftLines: countSpokenLines(draft?.files ?? []),
      key,
      language,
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
      waitingFor: extraBlocker(script.approvedAt !== null, language, narrator, lines),
    };
  };

  const readScene = ({ shots }: SavedScene, sceneIndex: number): VoicePart[] => {
    const lines = shots.flatMap((shot) => shot.lines).map(readLine);
    const groups = groupBySpeakers(lines, MAX_CONVERSATION_SPEAKERS);
    return groups.map((group, index) => {
      const scene = `Scene ${sceneIndex + 1}`;
      const title = groups.length > 1 ? `${scene}, part ${index + 1}` : scene;
      return toPart(title, group);
    });
  };

  const { storyId } = mustFindEpisode(db, episodeId);
  const closing = closingPart(
    script,
    language,
    narrator ?? null,
    followTextOf(db, storyId, language),
  );
  const vote = toPart(closing.title, [closing.line]);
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
  language?: Language,
): void => {
  const parts = listVoiceParts(db, episodeId, language);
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
