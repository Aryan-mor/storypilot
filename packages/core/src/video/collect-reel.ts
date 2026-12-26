import path from "node:path";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { findScript, type SavedShot, type Script } from "@packages/db/scripts/query";
import type { Reel } from "@packages/render/reel";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { keyOf, listDrawable, SCRIPT_FIRST, type DrawableItem } from "../storyboard/storyboard";
import { isPartReady } from "../voice/part-ready";
import { listVoiceParts, type VoicePart } from "../voice/voice-parts";
import { storyLanguage, voteCard } from "./vote-card";

/** Everything a video is made from. */
export interface ReadyReel {
  /** The same for as long as the video would look and sound the same. */
  key: string;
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
  items: readonly DrawableItem[];
  parts: readonly VoicePart[];
  picturesFolder: string;
  script: Script;
}

const toReel = (
  { items, parts, picturesFolder, script }: Sources,
  language: Reel["language"],
): ReadyReel => {
  const shots: readonly SavedShot[] = script.scenes.flatMap((scene) => scene.shots);
  const pictures = items.map(({ picture, title }) => {
    if (!picture) {
      throw new Error(`${title} has no picture`);
    }
    return picture;
  });
  const vote = parts.at(-1);
  if (!vote) {
    throw new Error("The script has no vote");
  }
  const { hook, options, question } = script;
  const words = [
    "video",
    language,
    hook,
    question,
    ...options,
    // A line can move to the next shot without a new picture or recording.
    ...shots.map(({ lines, motion }) => `${motion} ${String(lines.length)}`),
    ...parts.map(({ recording }) => recording?.id ?? ""),
  ];
  return {
    key: keyOf(words, pictures),
    reel: {
      card: voteCard(script),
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
): ReelPlan => {
  const { language } = mustFindEpisode(db, episodeId);
  const script = findScript(db, episodeId);
  if (!script?.approvedAt) {
    return { missing: [SCRIPT_FIRST], ready: null };
  }
  const items = listDrawable(db, episodeId).filter(({ kind }) => kind === "shot");
  const parts = listVoiceParts(db, episodeId);
  const missing = listMissing(items, parts);
  if (missing.length > 0) {
    return { missing, ready: null };
  }
  const sources = { items, parts, picturesFolder, script };
  return { missing: [], ready: toReel(sources, storyLanguage(language, script.question)) };
};
