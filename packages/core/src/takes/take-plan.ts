import type { CharacterId } from "@packages/db/characters/character-id";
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
import type { SpeechMode } from "@packages/db/stories/speech-modes";
import { listSpeech } from "@packages/db/stories/speech-query";
import type { Story } from "@packages/db/stories/table";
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
import { cameraOf, takePrompt, type Speech } from "./take-prompt";

/** Where a line is recorded: its part of the voice, and its place in that part. */
export interface VoicedLine {
  index: number;
  part: VoicePart;
}

/** Everything that one video of a shot is made from. */
export interface TakePlan {
  /** The recording that the lips follow. Null when nobody is seen speaking, or the model speaks. */
  guide: { lines: readonly VoicedLine[]; ownLines: readonly number[] } | null;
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
  db: Database;
  episodeId: EpisodeId;
  heard: readonly HeardLanguage[];
  script: Script;
  story: Story;
  world: World;
}

interface ShotContext {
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
const lookOf = (shot: SavedShot): string[] => [
  "take",
  shot.framing,
  ...[shot.cropX, shot.cropY, shot.cropZoom].map((value) => String(value ?? "")),
  cameraOf(shot),
  shot.movement,
];

const promptOf = (
  { db, episodeId, script, world }: Context,
  { shot, time }: ShotContext,
  speech?: Omit<Speech, "speaker"> & { speaker: CharacterId },
): { prompt: string; waitingFor: string | null } => {
  const people = listSeenPeople(db, episodeId, script, shot);
  const speaker = shot.characters.findIndex(({ id }) => id === speech?.speaker);
  const prompt = takePrompt({
    people,
    shot,
    ...(speech ? { speech: { ...speech, speaker } } : {}),
    time,
    world,
  });
  const hasChild = people.some(({ subject }) => subject === "child");
  return { prompt, waitingFor: hasChild ? unsafeWords(prompt) : null };
};

const sharedVersion = (context: Context, shotContext: ShotContext): TakeVersion => {
  const { heard, story } = context;
  const { index, picture, shot } = shotContext;
  const voices = heard.flatMap(({ shots, waitingFor }) => {
    const voice = shots[index]?.voice;
    return voice && waitingFor === null && findUnheard(voice) === null ? [voice] : [];
  });
  const [first] = heard;
  const unheard =
    voices.length > 0
      ? null
      : (first?.waitingFor ?? findUnheard(first?.shots[index]?.voice ?? []) ?? SCRIPT_FIRST);
  const { prompt, waitingFor } = promptOf(context, shotContext);
  return {
    language: null,
    lines: [],
    plan: {
      guide: null,
      key: keyOf([...lookOf(shot), "shared"], [picture]),
      picture,
      prompt,
      shot,
      spokenByModel: null,
      timing: story,
      voices,
    },
    waitingFor: unheard ?? waitingFor,
  };
};

const onCameraVersion = (
  context: Context,
  shotContext: ShotContext,
  speaker: CharacterId,
  { language, mode, shots, waitingFor: linesFirst }: HeardLanguage,
): TakeVersion => {
  const { index, picture, shot } = shotContext;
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
      guide: followsRecording ? { lines: voice, ownLines } : null,
      key: keyOf(
        [
          ...lookOf(shot),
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
    waitingFor: findUnheard(voice) ?? waitingFor,
  };
};

const listVersions = (
  context: Context,
  kind: ShotKind,
  item: DrawableItem,
  place: Omit<ShotContext, "picture">,
): TakeVersion[] => {
  const { isReady, picture, title } = item;
  const waits = `Approve the picture of ${title} first`;
  const isDrawn = isReady && picture !== null;
  switch (kind.kind) {
    case "unclear": {
      return [];
    }
    case "shared": {
      return [
        isDrawn
          ? sharedVersion(context, { ...place, picture })
          : { language: null, lines: [], plan: null, waitingFor: waits },
      ];
    }
    case "onCamera": {
      return context.heard.map((language) =>
        isDrawn
          ? onCameraVersion(context, { ...place, picture }, kind.speaker, language)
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
  const context: Context = {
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
  return script.scenes
    .flatMap(({ shots, time }) => shots.map((shot) => ({ shot, time })))
    .flatMap(({ shot, time }, index) => {
      const item = items[index];
      if (!item) {
        return [];
      }
      const kind = shotKind(shot);
      return [
        {
          kind: shot.usesPicture ? ("picture" as const) : kind.kind,
          picture: item.picture,
          shot,
          speaker: kind.kind === "onCamera" ? kind.speaker : null,
          speakers: visibleSpeakers(shot),
          title: item.title,
          versions: shot.usesPicture
            ? []
            : listVersions(context, kind, item, { index, shot, time }),
        },
      ];
    });
};
