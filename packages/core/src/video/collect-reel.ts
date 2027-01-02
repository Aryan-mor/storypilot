import path from "node:path";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { Language } from "@packages/db/episodes/languages";
import { isQuestionEnding } from "@packages/db/scripts/endings";
import { findScript, type SavedShot, type Script } from "@packages/db/scripts/query";
import { followTextOf } from "@packages/db/stories/follow-query";
import { listSpeech } from "@packages/db/stories/speech-query";
import type { Story } from "@packages/db/stories/table";
import { TAKE_FPS } from "@packages/local-video/take-format";
import { musicPath } from "@packages/render/audio";
import { LINE_LOUDNESS_LUFS, LINE_TRUE_PEAK_DB, QUIET_OFFSET_LU } from "@packages/render/loudness";
import type { Crop, Reel, Shot } from "@packages/render/reel";
import { FOLLOW_CARD_LEAD } from "@packages/render/timeline";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { listReelClips, type ReelClip } from "../flow-video/reel-clips";
import { findSpokenScript, sourceLanguage } from "../scripts/spoken-script";
import { mustFindStory } from "../stories/must-find-story";
import { mustEpisodeLanguage } from "../stories/story-languages";
import { keyOf, listDrawable, SCRIPT_FIRST, type DrawableItem } from "../storyboard/storyboard";
import { takeFilePath } from "../takes/take-files";
import { listTakes, missingTakes, type ShotTakeState } from "../takes/takes";
import { isPartReady } from "../voice/part-ready";
import { listVoiceParts, type VoicePart } from "../voice/voice-parts";
import type { SpokenShot } from "./aim-camera";
import { flashbackOf, isDipBefore } from "./shot-breaks";
import { FOLLOW_VERSION, spokenShots, spokenWords } from "./spoken-shots";
import { endingCard } from "./vote-card";

/** Everything a video is made from. */
export interface ReadyReel {
  /** The clips with their own sound, by the place of their shot in the reel. */
  clips: ReadonlyMap<number, ReelClip>;
  /** Places of the parts of scenes that only clips cover, which need no recording. */
  coveredParts: ReadonlySet<number>;
  /** The same for as long as the video would look and sound the same. */
  key: string;
  language: Language;
  reel: Reel;
  /** The parts of the scenes, in order. */
  sceneParts: readonly VoicePart[];
  /** For a story whose camera follows the speaker, by the place of the shot in the reel. */
  spokenShots?: readonly SpokenShot[] | undefined;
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

/** The places of the shots that the clips cover. */
const coveredShots = (clips: readonly ReelClip[]): ReadonlySet<number> =>
  new Set(
    clips.flatMap(({ firstShot, shotCount }) =>
      Array.from({ length: shotCount }, (_, index) => firstShot + index),
    ),
  );

/** The parts whose lines are all spoken inside a clip. */
const coveredParts = (
  lineCounts: readonly number[],
  covered: ReadonlySet<number>,
  parts: readonly VoicePart[],
): ReadonlySet<number> => {
  const lines = lineCounts.flatMap((count, shot) =>
    Array.from({ length: count }, () => covered.has(shot)),
  );
  const result = new Set<number>();
  let at = 0;
  for (const [index, part] of parts.entries()) {
    const own = lines.slice(at, at + part.lines.length);
    at += part.lines.length;
    if (own.length > 0 && own.every(Boolean)) {
      result.add(index);
    }
  }
  return result;
};

interface MergedShots {
  clips: Map<number, ReelClip>;
  shots: Shot[];
}

/** Puts one shot in place of the shots that a clip covers, with all their lines. */
const mergeClips = (
  shots: readonly Shot[],
  clips: readonly ReelClip[],
  picturesFolder: string,
): MergedShots => {
  const merged: MergedShots = { clips: new Map(), shots: [] };
  let at = 0;
  while (at < shots.length) {
    const clip = clips.find(({ firstShot }) => firstShot === at);
    const first = shots[at];
    if (!clip || !first) {
      merged.shots.push(...shots.slice(at, at + 1));
      at += 1;
      continue;
    }
    merged.clips.set(merged.shots.length, clip);
    merged.shots.push({
      ...(first.dipBefore ? { dipBefore: true } : {}),
      ...(first.flashback ? { flashback: true, flashbackCaption: first.flashbackCaption } : {}),
      image: path.join(picturesFolder, clip.startFrame),
      lines: shots.slice(at, at + clip.shotCount).flatMap(({ lines }) => lines),
      motion: "static",
      sfx: first.sfx,
      video: clip.file,
    });
    at += clip.shotCount;
  }
  return merged;
};

interface Sources {
  audioDir?: string | undefined;
  clips: readonly ReelClip[];
  coveredParts: ReadonlySet<number>;
  follow: string;
  isVideoEpisode: boolean;
  /** Missing when the camera does not follow the speaker. */
  spoken?: readonly SpokenShot[] | undefined;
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

const approvedVersionOf = (state: ShotTakeState | undefined, spokenIn: Language) => {
  if (!state || state.kind === "picture") {
    return undefined;
  }
  const version =
    state.kind === "shared"
      ? state.versions.find((candidate) => candidate.language === null)
      : state.versions.find((candidate) => candidate.language === spokenIn);
  return version?.approvedTake ? version : undefined;
};

/** A covered line can have no recording, so its words are what tells that it changed. */
const clipWords = (
  { shotCount, takeId, trimEndSeconds, trimStartSeconds }: ReelClip,
  covered: readonly { shot: SavedShot }[],
): string =>
  `clip:${takeId}:${String(shotCount)}:${String(trimStartSeconds)}:${String(trimEndSeconds ?? "")}:${JSON.stringify(
    covered.flatMap(({ shot }) => shot.lines.map(({ text }) => text)),
  )}`;

const toReel = ({
  audioDir,
  clips,
  coveredParts: inClips,
  follow,
  isVideoEpisode,
  items,
  language,
  parts,
  picturesFolder,
  script,
  spoken,
  spokenIn,
  story,
  takeStates,
  takesFolder,
}: Sources): ReadyReel => {
  const shotEntries = script.scenes.flatMap((scene) =>
    scene.shots.map((shot) => ({ scene, shot })),
  );
  const dips = shotEntries.map((entry, index) => isDipBefore(shotEntries[index - 1], entry));
  const resolvedTakes = isVideoEpisode
    ? shotEntries.map((_entry, index) => approvedVersionOf(takeStates[index], spokenIn))
    : [];
  const pictures = items.map(({ picture, title }, index) => {
    // A shot inside a clip needs no picture: the start frame of the clip stands for it.
    const inside = clips.find(
      ({ firstShot, shotCount }) => index >= firstShot && index < firstShot + shotCount,
    );
    if (inside) {
      return inside.startFrame;
    }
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
      const clip = clips.find(({ firstShot }) => firstShot === index);
      return [
        shot.motion,
        String(shot.lines.length),
        shot.framing,
        String(shot.cropX ?? ""),
        String(shot.cropY ?? ""),
        String(shot.cropZoom ?? ""),
        fb.isFlashback ? `fb:${fb.caption}` : "",
        ...(dips[index] ? ["dip"] : []),
        shot.sfx,
        ...(takeId ? [`take:${takeId}`] : []),
        // Only with a clip, so that the videos that were made before stay current.
        ...(clip ? [clipWords(clip, shotEntries.slice(index, index + clip.shotCount))] : []),
      ].join("|");
    }),
    // Only when the camera follows, so that the videos that were made before stay current.
    ...(spoken ? [FOLLOW_VERSION, ...spokenWords(spoken)] : []),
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
  const shots = shotEntries.map(({ scene, shot }, index): Shot => {
    const fb = flashbackOf(scene, shot);
    const crop = cropOf(shot);
    const version = resolvedTakes[index];
    const take = version?.approvedTake;
    const videoFile = take && takesFolder ? takeFilePath(takesFolder, take.id) : undefined;
    return {
      ...(crop ? { crop } : {}),
      ...(dips[index] ? { dipBefore: true } : {}),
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
  });
  const merged = mergeClips(shots, clips, picturesFolder);
  const sceneParts = parts.slice(0, -1);

  return {
    clips: merged.clips,
    coveredParts: inClips,
    key: keyOf(words, pictures),
    language,
    reel: {
      card,
      ...(ending === "to_be_continued" ? { cardLead: FOLLOW_CARD_LEAD } : {}),
      // Flow makes 24 frames a second, as the takes do.
      ...(isVideoEpisode || clips.length > 0 ? { fps: TAKE_FPS } : {}),
      hook,
      language,
      lineGapMs,
      ...(music ? { music } : {}),
      pace,
      shots: merged.shots,
      subtitleStyle,
    },
    sceneParts,
    spokenShots: spoken,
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
  clipsFolder?: string,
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
  const story = mustFindStory(db, episode.storyId);
  const spokenIn =
    listSpeech(db, story.id, story.languages).find((entry) => entry.language === wanted)
      ?.spokenIn ?? wanted;
  const shots = script.scenes.flatMap((scene) => scene.shots);
  const shotIds = shots.map(({ id }) => id);
  const isFollowing = story.followSpeaker && !isVideoEpisode;
  // A clip speaks the language of the script, so it serves only what is heard in that language.
  // The camera follows the speaker in pictures only.
  const { clips, problems } =
    clipsFolder && !isFollowing && spokenIn === sourceLanguage(db, episodeId)
      ? listReelClips(db, episodeId, shotIds, clipsFolder)
      : { clips: [], problems: [] };
  const covered = coveredShots(clips);
  const inClips = coveredParts(
    shots.map(({ lines }) => lines.length),
    covered,
    parts.slice(0, -1),
  );
  const needsTakes = isVideoEpisode && covered.size < shots.length;
  const missing = [
    ...problems,
    ...listMissing(
      items.filter((_item, index) => !covered.has(index)),
      parts.filter((_part, index) => !inClips.has(index)),
    ),
    ...(needsTakes
      ? missingTakes(
          db,
          episodeId,
          wanted,
          new Set(shotIds.filter((_id, index) => covered.has(index))),
        )
      : []),
    ...(needsTakes && !takesFolder ? ["Connect a WanGP folder under Connections first"] : []),
  ];
  if (missing.length > 0) {
    return { missing, ready: null };
  }
  return {
    missing: [],
    ready: toReel({
      audioDir,
      clips,
      coveredParts: inClips,
      follow: followTextOf(db, story.id, wanted),
      isVideoEpisode,
      items,
      language: wanted,
      parts,
      picturesFolder,
      script,
      spoken: isFollowing ? spokenShots(db, episodeId, script, picturesFolder) : undefined,
      spokenIn,
      story,
      takeStates: isVideoEpisode ? listTakes(db, episodeId) : [],
      takesFolder,
    }),
  };
};
