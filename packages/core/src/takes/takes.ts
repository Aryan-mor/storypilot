import type { CharacterId } from "@packages/db/characters/character-id";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { languageName, type Language } from "@packages/db/episodes/languages";
import type { PictureName } from "@packages/db/pictures/picture-name";
import type { LineContent } from "@packages/db/scripts/query";
import type { ShotId } from "@packages/db/scripts/script-id";
import { listSpeech } from "@packages/db/stories/speech-query";
import { approveTake, deleteTake, findTake, listEpisodeTakes } from "@packages/db/takes/query";
import type { EpisodeTake } from "@packages/db/takes/table";
import type { TakeId } from "@packages/db/takes/take-id";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { mustFindStory } from "../stories/must-find-story";
import { removeTakeFile } from "./take-files";
import { planTakes, type ShotPlan, type TakeVersion } from "./take-plan";

export interface TakeEntry {
  approvedAt: number | null;
  createdAt: number;
  frames: number;
  id: TakeId;
  isApproved: boolean;
  key: string;
  prompt: string;
  seed: number;
}

export interface ShotVersionState {
  approvedTake: TakeEntry | null;
  key: string | null;
  language: Language | null;
  lines: readonly LineContent[];
  mode: "model" | "recording" | "shared" | null;
  prompt: string | null;
  takes: TakeEntry[];
  waitingFor: string | null;
}

export interface ShotTakeState {
  kind: ShotPlan["kind"];
  movement: string;
  picture: PictureName | null;
  shotId: ShotId;
  speaker: CharacterId | null;
  speakers: readonly CharacterId[];
  title: string;
  usesPicture: boolean;
  versions: ShotVersionState[];
  /** More than one person speaks in this shot: why a video cannot show them all, and what to do. */
  warning: string | null;
}

const toEntry = (take: EpisodeTake): TakeEntry => ({
  approvedAt: take.approvedAt?.getTime() ?? null,
  createdAt: take.createdAt.getTime(),
  frames: take.frames,
  id: take.id,
  isApproved: take.approvedAt !== null,
  key: take.key,
  prompt: take.prompt,
  seed: take.seed,
});

const modeOf = (version: TakeVersion): ShotVersionState["mode"] => {
  if (!version.plan) {
    return null;
  }
  if (version.language === null) {
    return "shared";
  }
  return version.plan.guide ? "recording" : "model";
};

const toVersionState = (
  version: TakeVersion,
  byKey: ReadonlyMap<string, EpisodeTake[]>,
): ShotVersionState => {
  const key = version.plan?.key ?? null;
  const takes = key === null ? [] : (byKey.get(key) ?? []).map(toEntry);
  return {
    approvedTake: takes.find(({ isApproved }) => isApproved) ?? null,
    key,
    language: version.language,
    lines: version.lines,
    mode: modeOf(version),
    prompt: version.plan?.prompt ?? null,
    takes,
    waitingFor: version.waitingFor,
  };
};

/** All video shots of an episode, their current plans, and the saved takes for each version. */
export const listTakes = (db: Database, episodeId: EpisodeId): ShotTakeState[] => {
  mustFindEpisode(db, episodeId);
  const byKey = new Map<string, EpisodeTake[]>();
  for (const take of listEpisodeTakes(db, episodeId)) {
    const group = byKey.get(take.key);
    if (group) {
      group.push(take);
    } else {
      byKey.set(take.key, [take]);
    }
  }
  return planTakes(db, episodeId).map((shotPlan) => ({
    kind: shotPlan.kind,
    movement: shotPlan.shot.movement,
    picture: shotPlan.picture,
    shotId: shotPlan.shot.id,
    speaker: shotPlan.speaker,
    speakers: shotPlan.speakers,
    title: shotPlan.title,
    usesPicture: shotPlan.shot.usesPicture,
    versions: shotPlan.versions.map((version) => toVersionState(version, byKey)),
    warning: shotPlan.warning,
  }));
};

/** Approves a saved take if it still matches the current picture, movement, words and recording. */
export const approveShotTake = (db: Database, episodeId: EpisodeId, takeId: TakeId): TakeEntry => {
  mustFindEpisode(db, episodeId);
  const take = findTake(db, takeId);
  if (take?.episodeId !== episodeId) {
    throw new Error("This take no longer exists");
  }
  const currentKeys = new Set(
    planTakes(db, episodeId).flatMap(({ versions }) =>
      versions.flatMap(({ plan }) => (plan ? [plan.key] : [])),
    ),
  );
  if (!currentKeys.has(take.key)) {
    throw new Error("This shot has changed since this take was made. Make a new take first");
  }
  approveTake(db, take);
  const updated = findTake(db, takeId);
  if (!updated) {
    throw new Error("This take no longer exists");
  }
  return toEntry(updated);
};

/** Deletes a take from the database and removes its video file from disk. */
export const deleteShotTake = async (
  db: Database,
  takesFolder: string | undefined,
  episodeId: EpisodeId,
  takeId: TakeId,
): Promise<void> => {
  mustFindEpisode(db, episodeId);
  const take = findTake(db, takeId);
  if (take?.episodeId !== episodeId) {
    throw new Error("This take no longer exists");
  }
  deleteTake(db, takeId);
  if (takesFolder) {
    await removeTakeFile(takesFolder, takeId);
  }
};

/** Shots whose approved video is still missing before the episode can be assembled in `language`. */
export const missingTakes = (
  db: Database,
  episodeId: EpisodeId,
  language: Language,
  /** Shots that need no video of their own. */
  covered: ReadonlySet<ShotId> = new Set(),
): string[] => {
  const episode = mustFindEpisode(db, episodeId);
  if (episode.visuals !== "video") {
    return [];
  }
  const story = mustFindStory(db, episode.storyId);
  const spokenIn =
    listSpeech(db, story.id, story.languages).find((entry) => entry.language === language)
      ?.spokenIn ?? language;
  const states = listTakes(db, episodeId);
  const unapproved = states
    .filter(({ kind, shotId, versions }) => {
      if (kind === "picture" || covered.has(shotId)) {
        return false;
      }
      const version =
        kind === "shared"
          ? versions.find((candidate) => candidate.language === null)
          : versions.find((candidate) => candidate.language === spokenIn);
      return version?.approvedTake === null;
    })
    .map(({ title }) => title);
  return [
    ...(unapproved.length > 0
      ? [`Approve the ${languageName(spokenIn)} shot videos of: ${unapproved.join("; ")}`]
      : []),
  ];
};
