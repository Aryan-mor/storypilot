import path from "node:path";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { Language } from "@packages/db/episodes/languages";
import { isQuestionEnding } from "@packages/db/scripts/endings";
import {
  findScript,
  type SavedScene,
  type SavedShot,
  type Script,
} from "@packages/db/scripts/query";
import { followTextOf } from "@packages/db/stories/follow-query";
import { listSpeech } from "@packages/db/stories/speech-query";
import type { Story } from "@packages/db/stories/table";
import { TAKE_FPS } from "@packages/local-video/take-format";
import { musicPath } from "@packages/render/audio";
import { LINE_LOUDNESS_LUFS, LINE_TRUE_PEAK_DB, QUIET_OFFSET_LU } from "@packages/render/loudness";
import type { Crop, Reel } from "@packages/render/reel";
import { FOLLOW_CARD_LEAD } from "@packages/render/timeline";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { findSpokenScript, sourceLanguage } from "../scripts/spoken-script";
import { mustFindStory } from "../stories/must-find-story";
import { mustEpisodeLanguage } from "../stories/story-languages";
import { keyOf, listDrawable, SCRIPT_FIRST, type DrawableItem } from "../storyboard/storyboard";
import { takeFilePath } from "../takes/take-files";
import { listTakes, missingTakes, type ShotTakeState } from "../takes/takes";
import { isPartReady } from "../voice/part-ready";
import { listVoiceParts, type VoicePart } from "../voice/voice-parts";
import { endingCard } from "./vote-card";

/** Everything a video is made from. */
export interface ReadyReel {
  /** The same for as long as the video would look and sound the same. */
  key: string;
  language: Language;
  reel: Reel;
  /** The parts of the scenes, in order. */
  sceneParts: readonly VoicePart[];
  vote: VoicePart;
}

export type ReelPlan = { missing: string[]; ready: null } | { missing: []; ready: ReadyReel };

const titles = (items: readonly { title: string }[]): string =>
  items.map(({ title }) => title).join("; ");

const listMissing = (shots: readonly DrawableItem[], parts: readonly VoicePart[]): string[] => {
  const undrawn = shots.filter(({ isReady }) => !isReady);
  const unheard = parts.filter((part) => !isPartReady(part));
  return [
    ...(undrawn.length > 0 ? [`Approve the pictures of: ${titles(undrawn)}`] : []),
    ...(unheard.length > 0 ? [`Approve the recordings of: ${titles(unheard)}`] : []),
  ];
};

interface Sources {
  audioDir?: string | undefined;
  follow: string;
  isVideoEpisode: boolean;
  items: readonly DrawableItem[];
  language: Language;
  parts: readonly VoicePart[];
  picturesFolder: string;
  script: Script;
  spokenIn: Language;
  story: Story;
  takeStates: readonly ShotTakeState[];
  takesFolder?: string | undefined;
}

const cropOf = ({ cropX, cropY, cropZoom }: SavedShot): Crop | undefined =>
  cropX === null && cropY === null && cropZoom === null
    ? undefined
    : {
        x: cropX ?? undefined,
        y: cropY ?? undefined,
        zoom: cropZoom ?? undefined,
      };

const flashbackOf = (
  scene: SavedScene,
  shot: SavedShot,
): { caption: string; isFlashback: boolean } => {
  const isFlashback = shot.isFlashback || scene.isFlashback;
  const caption = isFlashback
    ? (shot.isFlashback ? shot.flashbackCaption : "") ||
      (scene.isFlashback ? scene.flashbackCaption : "")
    : "";
  return { caption, isFlashback };
};

const approvedVersionOf = (
  state: ShotTakeState | undefined,
  spokenIn: Language,
) => {
  if (!state || state.kind === "picture" || state.kind === "unclear") {
    return undefined;
  }
  const version =
    state.kind === "shared"
      ? state.versions.find((candidate) => candidate.language === null)
      : state.versions.find((candidate) => candidate.language === spokenIn);
  return version?.approvedTake ? version : undefined;
};

const toReel = ({
  audioDir,
  follow,
  isVideoEpisode,
  items,
  language,
  parts,
  picturesFolder,
  script,
  spokenIn,
  story,
  takeStates,
  takesFolder,
}: Sources): ReadyReel => {
  const shotEntries = script.scenes.flatMap((scene) =>
    scene.shots.map((shot) => ({ scene, shot })),
  );
  const resolvedTakes = isVideoEpisode
    ? shotEntries.map((_entry, index) => approvedVersionOf(takeStates[index], spokenIn))
    : [];
  const pictures = items.map(({ picture, title }) => {
    if (!picture) {
      throw new Error(`${title} has no picture`);
    }
    return picture;
  });
  const vote = parts.at(-1);
  if (!vote) {
    throw new Error(
      isQuestionEnding(script.ending) ? "The script has no vote" : "The script has no end card",
    );
  }
  const { ending, hook, options, question, teaser } = script;
  const { lineGapMs, musicTrack, pace, subtitleStyle } = story;
  const music = musicPath(musicTrack, audioDir);
  const card = endingCard(script, language, follow);
  const styleWords = [
    "style",
    pace,
    String(lineGapMs),
    musicTrack,
    subtitleStyle,
    ...shotEntries.map(({ scene, shot }, index) => {
      const fb = flashbackOf(scene, shot);
      const takeId = isVideoEpisode ? resolvedTakes[index]?.approvedTake?.id : undefined;
      return [
        shot.motion,
        String(shot.lines.length),
        shot.framing,
        String(shot.cropX ?? ""),
        String(shot.cropY ?? ""),
        String(shot.cropZoom ?? ""),
        fb.isFlashback ? `fb:${fb.caption}` : "",
        shot.sfx,
        ...(takeId ? [`take:${takeId}`] : []),
      ].join("|");
    }),
  ];
  const words = isQuestionEnding(ending)
    ? [
        "video",
        language,
        "line-loudness",
        String(LINE_LOUDNESS_LUFS),
        String(QUIET_OFFSET_LU),
        String(LINE_TRUE_PEAK_DB),
        hook,
        question,
        ...options,
        ...styleWords,
        ...(isVideoEpisode ? ["visuals:video", `fps:${String(TAKE_FPS)}`] : []),
        ...parts.map(({ recording }) => recording?.id ?? ""),
      ]
    : [
        "video",
        language,
        "line-loudness",
        String(LINE_LOUDNESS_LUFS),
        String(QUIET_OFFSET_LU),
        String(LINE_TRUE_PEAK_DB),
        hook,
        ending,
        "title" in card ? card.title : "",
        ...(ending === "to_be_continued" ? [teaser, follow] : []),
        ...styleWords,
        ...(isVideoEpisode ? ["visuals:video", `fps:${String(TAKE_FPS)}`] : []),
        ...parts.map(({ recording }) => recording?.id ?? ""),
      ];
  return {
    key: keyOf(words, pictures),
    language,
    reel: {
      card,
      ...(ending === "to_be_continued" ? { cardLead: FOLLOW_CARD_LEAD } : {}),
      ...(isVideoEpisode ? { fps: TAKE_FPS } : {}),
      hook,
      language,
      lineGapMs,
      ...(music ? { music } : {}),
      pace,
      shots: shotEntries.map(({ scene, shot }, index) => {
        const fb = flashbackOf(scene, shot);
        const crop = cropOf(shot);
        const version = resolvedTakes[index];
        const take = version?.approvedTake;
        const videoFile = take && takesFolder ? takeFilePath(takesFolder, take.id) : undefined;
        return {
          ...(crop ? { crop } : {}),
          ...(fb.isFlashback ? { flashback: true, flashbackCaption: fb.caption } : {}),
          framing: shot.framing,
          image: path.join(picturesFolder, pictures[index] ?? ""),
          lines: shot.lines.map(({ text }) => text),
          motion: shot.motion,
          sfx: shot.sfx,
          ...(videoFile
            ? {
                ...(version?.mode === "model" ? { useVideoAudio: true } : {}),
                video: videoFile,
              }
            : {}),
        };
      }),
      subtitleStyle,
    },
    sceneParts: parts.slice(0, -1),
    vote,
  };
};

/** What is still missing for the video of an episode, or everything it is made from. */
export const collectReel = (
  db: Database,
  episodeId: EpisodeId,
  picturesFolder: string,
  language?: Language,
  audioDir?: string,
  takesFolder?: string,
): ReelPlan => {
  const source = findScript(db, episodeId);
  if (!source?.approvedAt) {
    return { missing: [SCRIPT_FIRST], ready: null };
  }
  const wanted = language ?? sourceLanguage(db, episodeId);
  mustEpisodeLanguage(db, episodeId, wanted);
  const script = findSpokenScript(db, episodeId, wanted);
  if (!script?.approvedAt) {
    return {
      missing: [
        wanted === sourceLanguage(db, episodeId)
          ? SCRIPT_FIRST
          : "Approve the lines of this language first",
      ],
      ready: null,
    };
  }
  const episode = mustFindEpisode(db, episodeId);
  const isVideoEpisode = episode.visuals === "video";
  const items = listDrawable(db, episodeId).filter(({ kind }) => kind === "shot");
  const parts = listVoiceParts(db, episodeId, wanted);
  const missing = [
    ...listMissing(items, parts),
    ...(isVideoEpisode ? missingTakes(db, episodeId, wanted) : []),
    ...(isVideoEpisode && !takesFolder ? ["Connect a WanGP folder under Connections first"] : []),
  ];
  if (missing.length > 0) {
    return { missing, ready: null };
  }
  const story = mustFindStory(db, episode.storyId);
  const spokenIn =
    listSpeech(db, story.id, story.languages).find((entry) => entry.language === wanted)
      ?.spokenIn ?? wanted;
  return {
    missing: [],
    ready: toReel({
      audioDir,
      follow: followTextOf(db, story.id, wanted),
      isVideoEpisode,
      items,
      language: wanted,
      parts,
      picturesFolder,
      script,
      spokenIn,
      story,
      takeStates: isVideoEpisode ? listTakes(db, episodeId) : [],
      takesFolder,
    }),
  };
};
