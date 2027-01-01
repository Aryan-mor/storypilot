import type { CharacterId } from "@packages/db/characters/character-id";
import { listCast } from "@packages/db/characters/query";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { languageName, type Language } from "@packages/db/episodes/languages";
import type { PictureName } from "@packages/db/pictures/picture-name";
import {
  findScript,
  type LineContent,
  type SavedShot,
  type Script,
} from "@packages/db/scripts/query";
import type { ShotId } from "@packages/db/scripts/script-id";
import type { SpeechMode } from "@packages/db/stories/speech-modes";
import { listSpeech } from "@packages/db/stories/speech-query";
import type { Story } from "@packages/db/stories/table";
import { listEpisodeTakes } from "@packages/db/takes/query";
import type { EpisodeTake } from "@packages/db/takes/table";
import type { TakeId } from "@packages/db/takes/take-id";
import { toProblem } from "../problem";
import { findSpokenScript, sourceLanguage } from "../scripts/spoken-script";
import { storyOfEpisode } from "../stories/story-languages";
import {
  keyOf,
  listDrawable,
  SCRIPT_FIRST,
  unsafeWords,
  type DrawableItem,
} from "../storyboard/storyboard";
import { isPartReady } from "../voice/part-ready";
import { listVoiceParts, type VoicePart } from "../voice/voice-parts";
import { mustFindWorld } from "../worlds/must-find-world";
import type { World } from "../worlds/world";
import { listSeenPeople } from "./seen-people";
import { shotKind, visibleSpeakers, type ShotKind } from "./shot-kind";
import { shotWarning } from "./shot-warning";
import {
  checkTalkingPicture,
  planShotContinuity,
  type ImagePromptMode,
  type ShotContinuity,
} from "./take-continuity";
import { cameraOf, takePrompt, type Speech } from "./take-prompt";

/** Where a line is recorded: its part of the voice, and its place in that part. */
export interface VoicedLine {
  index: number;
  part: VoicePart;
}

/** Everything that one video of a shot is made from. */
export interface TakePlan {
  /** Approved previous take whose last frame starts this clip, when chaining split clips. */
  chainsFrom: { frames: number; shotId: ShotId; takeId: TakeId; title: string } | null;
  /** The recording that the lips follow. Null when nobody is seen speaking, or the model speaks. */
  guide: { lines: readonly VoicedLine[]; ownLines: readonly number[] } | null;
  /** Consistent across consecutive clips sharing the same picture/crop (never mixes `S` and `SE`). */
  imagePromptMode: ImagePromptMode;
  /** The same for as long as the video would show and say the same. */
  key: string;
  picture: PictureName;
  prompt: string;
  shot: SavedShot;
  /** What the model says by itself, which decides the length. */
  spokenByModel: string | null;
  /** How the voices of the shot are timed in the finished video. */
  timing: Pick<Story, "lineGapMs" | "pace">;
  /** The recordings of each language that uses this video. The longest decides the length. */
  voices: readonly (readonly VoicedLine[])[];
}

/** The videos of a shot in one language, or in all of them. */
export interface TakeVersion {
  /** Null for one that all languages share. */
  language: Language | null;
  /** What is said by the one who is seen speaking. */
  lines: readonly LineContent[];
  plan: TakePlan | null;
  /** Why it cannot be made yet. */
  waitingFor: string | null;
}

export interface ShotPlan {
  /** `picture` when the user wants no video of this shot. */
  kind: ShotKind["kind"] | "picture";
  picture: PictureName | null;
  shot: SavedShot;
  speaker: CharacterId | null;
  /** Those who can be chosen as the one who is seen speaking. */
  speakers: readonly CharacterId[];
  title: string;
  /** Empty when no video is wanted, or while it is not clear who is seen speaking. */
  versions: readonly TakeVersion[];
  /** Set when more than one person speaks in the shot, with the advice to split it. */
  warning: string | null;
}

/** One language that is heard in the episode. */
interface HeardLanguage {
  language: Language;
  mode: SpeechMode;
  /** In the order of the script. Empty while the lines cannot be used. */
  shots: readonly { lines: readonly LineContent[]; voice: readonly VoicedLine[] }[];
  waitingFor: string | null;
}

interface Context {
  approvedByKey: ReadonlyMap<string, EpisodeTake>;
  db: Database;
  episodeId: EpisodeId;
  heard: readonly HeardLanguage[];
  script: Script;
  story: Story;
  world: World;
}

interface ShotContext {
  chainsFrom: TakePlan["chainsFrom"];
  continuity: ShotContinuity;
  index: number;
  picture: PictureName;
  shot: SavedShot;
  time: string;
}

const readHeard = (
  db: Database,
  episodeId: EpisodeId,
  { language, mode }: { language: Language; mode: SpeechMode },
): HeardLanguage => {
  const waits = (waitingFor: string): HeardLanguage => ({ language, mode, shots: [], waitingFor });
  try {
    const script = findSpokenScript(db, episodeId, language);
    if (!script?.approvedAt) {
      return waits(
        language === sourceLanguage(db, episodeId)
          ? SCRIPT_FIRST
          : `Approve the ${languageName(language)} lines first`,
      );
    }
    // The last part is the end card, which no shot shows.
    const voiced = listVoiceParts(db, episodeId, language)
      .slice(0, -1)
      .flatMap((part) => part.lines.map((_line, index) => ({ index, part })));
    const shots = script.scenes
      .flatMap((scene) => scene.shots)
      .map(({ lines }) => ({ lines, voice: voiced.splice(0, lines.length) }));
    return { language, mode, shots, waitingFor: null };
  } catch (error) {
    return waits(toProblem(error).problem);
  }
};

const findUnheard = (voice: readonly VoicedLine[]): string | null => {
  const unready = voice.find(({ part }) => !isPartReady(part));
  return unready ? `Approve the recording of ${unready.part.title} first` : null;
};

/** What every video of a shot depends on. A better text of the app keeps the saved videos. */
const lookOf = (
  shot: SavedShot,
  continuity: ShotContinuity,
  chainsFrom: TakePlan["chainsFrom"],
): string[] => [
  "take",
  shot.framing,
  ...[shot.cropX, shot.cropY, shot.cropZoom].map((value) => String(value ?? "")),
  cameraOf(continuity.mode === "SE" ? { motion: "static" } : shot),
  shot.movement,
  continuity.mode,
  ...(chainsFrom ? [`chain:${chainsFrom.takeId}`] : []),
];

const promptOf = (
  { db, episodeId, script, world }: Context,
  { continuity, shot, time }: ShotContext,
  speech?: Omit<Speech, "speaker"> & { speaker: CharacterId },
): { prompt: string; waitingFor: string | null } => {
  const seen = listSeenPeople(db, episodeId, script, shot);
  const seenSpeaker = shot.characters.findIndex(({ id }) => id === speech?.speaker);
  // A close-up crop of a picture of several people shows the speaker only.
  const isCrop = shot.framing === "closeup" || shot.framing === "insert";
  const alone =
    speech && isCrop ? [seen[seenSpeaker]].filter((person) => person !== undefined) : [];
  const people = alone.length > 0 ? alone : seen;
  const speaker = alone.length > 0 ? 0 : seenSpeaker;
  // Keep camera wording aligned with the locked end frame when the group uses SE.
  const effectiveShot = continuity.mode === "SE" ? { ...shot, motion: "static" as const } : shot;
  const prompt = takePrompt({
    people,
    shot: effectiveShot,
    ...(speech ? { speech: { ...speech, speaker } } : {}),
    time,
    world,
  });
  const hasChild = people.some(({ subject }) => subject === "child");
  return { prompt, waitingFor: hasChild ? unsafeWords(prompt) : null };
};

const sharedVersion = (context: Context, shotContext: ShotContext): TakeVersion => {
  const { heard, story } = context;
  const { chainsFrom, continuity, index, picture, shot } = shotContext;
  const voices = heard.flatMap(({ shots, waitingFor }) => {
    const voice = shots[index]?.voice;
    return voice && waitingFor === null && findUnheard(voice) === null ? [voice] : [];
  });
  const [first] = heard;
  const unheard =
    voices.length > 0
      ? null
      : (first?.waitingFor ?? findUnheard(first?.shots[index]?.voice ?? []) ?? SCRIPT_FIRST);
  const chainWait =
    continuity.chainsFrom && chainsFrom === null
      ? `Approve the video of ${continuity.chainsFrom.title} first`
      : null;
  const { prompt, waitingFor } = promptOf(context, shotContext);
  return {
    language: null,
    lines: [],
    plan: {
      chainsFrom,
      guide: null,
      imagePromptMode: continuity.mode,
      key: keyOf([...lookOf(shot, continuity, chainsFrom), "shared"], [picture]),
      picture,
      prompt,
      shot,
      spokenByModel: null,
      timing: story,
      voices,
    },
    waitingFor: chainWait ?? unheard ?? waitingFor,
  };
};

const onCameraVersion = (
  context: Context,
  shotContext: ShotContext,
  speaker: CharacterId,
  { language, mode, shots, waitingFor: linesFirst }: HeardLanguage,
): TakeVersion => {
  const { chainsFrom, continuity, index, picture, shot } = shotContext;
  const { lines = [], voice = [] } = shots[index] ?? {};
  const ownLines = lines.flatMap((line, place) => (line.speaker === speaker ? [place] : []));
  const own = lines.filter((line) => line.speaker === speaker);
  if (linesFirst !== null) {
    return { language, lines: [], plan: null, waitingFor: linesFirst };
  }
  const hasOtherVoices = own.length < lines.length;
  // The model cannot leave room for the lines of others, so then the recording leads.
  const followsRecording = mode === "recording" || hasOtherVoices;
  const { prompt, waitingFor } = promptOf(context, shotContext, {
    hasOtherVoices,
    language,
    lines: own,
    mode: followsRecording ? "recording" : "model",
    speaker,
  });
  const talkingPictureWait = checkTalkingPicture(shot.picture);
  const chainWait =
    continuity.chainsFrom && chainsFrom === null
      ? `Approve the video of ${continuity.chainsFrom.title} first`
      : null;
  const { lineGapMs, pace } = context.story;
  const heardWords = [
    String(lineGapMs),
    pace,
    ...voice.map(({ index: place, part }) => `${part.recording?.id ?? ""}:${String(place)}`),
  ];
  const words = own.flatMap(({ style, text }) => [style, text]);
  return {
    language,
    lines: own,
    plan: {
      chainsFrom,
      guide: followsRecording ? { lines: voice, ownLines } : null,
      imagePromptMode: continuity.mode,
      key: keyOf(
        [
          ...lookOf(shot, continuity, chainsFrom),
          "onCamera",
          language,
          speaker,
          followsRecording ? "recording" : "model",
          ...words,
          ...heardWords,
        ],
        [picture],
      ),
      picture,
      prompt,
      shot,
      spokenByModel: followsRecording ? null : own.map(({ text }) => text).join(" "),
      timing: { lineGapMs, pace },
      voices: [voice],
    },
    waitingFor: talkingPictureWait ?? chainWait ?? findUnheard(voice) ?? waitingFor,
  };
};

const chainForVersion = (
  approvedByKey: ReadonlyMap<string, EpisodeTake>,
  previousPlan: ShotPlan | undefined,
  language: Language | null,
  continuity: ShotContinuity,
): TakePlan["chainsFrom"] => {
  if (!continuity.chainsFrom || !previousPlan) {
    return null;
  }
  const prevVersion =
    previousPlan.versions.find((candidate) => candidate.language === language) ??
    previousPlan.versions.find((candidate) => candidate.language === null);
  const prevKey = prevVersion?.plan?.key;
  const prevTake = prevKey === undefined ? undefined : approvedByKey.get(prevKey);
  return prevTake
    ? {
        frames: prevTake.frames,
        shotId: continuity.chainsFrom.shotId,
        takeId: prevTake.id,
        title: continuity.chainsFrom.title,
      }
    : null;
};

const listVersions = (
  context: Context,
  kind: ShotKind,
  item: DrawableItem,
  place: Omit<ShotContext, "chainsFrom" | "picture">,
  previousPlan: ShotPlan | undefined,
): TakeVersion[] => {
  const { isReady, picture, title } = item;
  const waits = `Approve the picture of ${title} first`;
  const isDrawn = isReady && picture !== null;
  switch (kind.kind) {
    case "shared": {
      return [
        isDrawn
          ? sharedVersion(context, {
              ...place,
              chainsFrom: chainForVersion(
                context.approvedByKey,
                previousPlan,
                null,
                place.continuity,
              ),
              picture,
            })
          : { language: null, lines: [], plan: null, waitingFor: waits },
      ];
    }
    case "onCamera": {
      return context.heard.map((language) =>
        isDrawn
          ? onCameraVersion(
              context,
              {
                ...place,
                chainsFrom: chainForVersion(
                  context.approvedByKey,
                  previousPlan,
                  language.language,
                  place.continuity,
                ),
                picture,
              },
              kind.speaker,
              language,
            )
          : { language: language.language, lines: [], plan: null, waitingFor: waits },
      );
    }
  }
};

/** The videos that the shots of an episode need, in the order of the script. */
export const planTakes = (db: Database, episodeId: EpisodeId): ShotPlan[] => {
  const script = findScript(db, episodeId);
  if (!script) {
    return [];
  }
  const story = storyOfEpisode(db, episodeId);
  const approvedByKey = new Map<string, EpisodeTake>();
  for (const take of listEpisodeTakes(db, episodeId)) {
    if (take.approvedAt !== null) {
      approvedByKey.set(take.key, take);
    }
  }
  const context: Context = {
    approvedByKey,
    db,
    episodeId,
    // A language that is only read takes the videos of the one that is heard.
    heard: listSpeech(db, story.id, story.languages)
      .filter(({ language, spokenIn }) => language === spokenIn)
      .map((speech) => readHeard(db, episodeId, speech)),
    script,
    story,
    world: mustFindWorld(db, story.world),
  };
  const items = listDrawable(db, episodeId).filter(({ kind }) => kind === "shot");
  const flatShots = script.scenes.flatMap(({ shots, time }) =>
    shots.map((shot) => ({ shot, time })),
  );
  const continuities = planShotContinuity(
    flatShots.map(({ shot }, index) => {
      const item = items[index];
      return {
        isPicture: shot.usesPicture,
        motion: shot.motion,
        picture: item?.picture ?? null,
        shot,
        title: item?.title ?? "",
      };
    }),
  );
  const names = new Map(listCast(db, episodeId).map(({ id, name }) => [id, name]));
  const plans: ShotPlan[] = [];
  for (const [index, { shot, time }] of flatShots.entries()) {
    const item = items[index];
    const continuity = continuities[index];
    if (!item || !continuity) {
      continue;
    }
    const kind = shotKind(shot);
    const previousPlan = continuity.chainsFrom ? plans[continuity.chainsFrom.index] : undefined;
    plans.push({
      kind: shot.usesPicture ? ("picture" as const) : kind.kind,
      picture: item.picture,
      shot,
      speaker: kind.kind === "onCamera" ? kind.speaker : null,
      speakers: visibleSpeakers(shot),
      title: item.title,
      versions: shot.usesPicture
        ? []
        : listVersions(context, kind, item, { continuity, index, shot, time }, previousPlan),
      warning: shot.usesPicture ? null : shotWarning(shot, names),
    });
  }
  return plans;
};
