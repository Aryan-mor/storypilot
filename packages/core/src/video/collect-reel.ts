import path from "node:path";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { Language } from "@packages/db/episodes/languages";
import { isQuestionEnding } from "@packages/db/scripts/endings";
import { findScript, type SavedShot, type Script } from "@packages/db/scripts/query";
import { followTextOf } from "@packages/db/stories/follow-query";
import { LINE_LOUDNESS_LUFS, LINE_TRUE_PEAK_DB, QUIET_OFFSET_LU } from "@packages/render/loudness";
import type { Reel } from "@packages/render/reel";
import { FOLLOW_CARD_LEAD } from "@packages/render/timeline";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { findSpokenScript, sourceLanguage } from "../scripts/spoken-script";
import { mustEpisodeLanguage } from "../stories/story-languages";
import { keyOf, listDrawable, SCRIPT_FIRST, type DrawableItem } from "../storyboard/storyboard";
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
  follow: string;
  items: readonly DrawableItem[];
  language: Language;
  parts: readonly VoicePart[];
  picturesFolder: string;
  script: Script;
}

const toReel = ({ follow, items, language, parts, picturesFolder, script }: Sources): ReadyReel => {
  const shots: readonly SavedShot[] = script.scenes.flatMap((scene) => scene.shots);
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
  const card = endingCard(script, language, follow);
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
        // A line can move to the next shot without a new picture or recording.
        ...shots.map(({ lines, motion }) => `${motion} ${String(lines.length)}`),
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
        ...shots.map(({ lines, motion }) => `${motion} ${String(lines.length)}`),
        ...parts.map(({ recording }) => recording?.id ?? ""),
      ];
  return {
    key: keyOf(words, pictures),
    language,
    reel: {
      card,
      ...(ending === "to_be_continued" ? { cardLead: FOLLOW_CARD_LEAD } : {}),
      hook,
      language,
      shots: shots.map(({ lines, motion }, index) => ({
        image: path.join(picturesFolder, pictures[index] ?? ""),
        lines: lines.map(({ text }) => text),
        motion,
      })),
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
  const items = listDrawable(db, episodeId).filter(({ kind }) => kind === "shot");
  const parts = listVoiceParts(db, episodeId, wanted);
  const missing = listMissing(items, parts);
  if (missing.length > 0) {
    return { missing, ready: null };
  }
  return {
    missing: [],
    ready: toReel({
      follow: followTextOf(db, mustFindEpisode(db, episodeId).storyId, wanted),
      items,
      language: wanted,
      parts,
      picturesFolder,
      script,
    }),
  };
};
