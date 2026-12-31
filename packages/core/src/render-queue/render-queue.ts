import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { LANGUAGES, type Language } from "@packages/db/episodes/languages";
import type { ShotId } from "@packages/db/scripts/script-id";
import { listSpeech } from "@packages/db/stories/speech-query";
import { mustFindEpisode } from "../episodes/must-find-episode";
import type { Problem } from "../problem";
import { runAbortable } from "../run-abortable";
import { mustFindStory } from "../stories/must-find-story";
import type { TakeMaker } from "../takes/take-maker";
import { approveShotTake, listTakes, missingTakes } from "../takes/takes";
import type { VideoMaker } from "../video/video-maker";

export const AFTER_ACTIONS = ["nothing", "sleep", "hibernate", "shutdown"] as const;
export type AfterAction = (typeof AFTER_ACTIONS)[number];

export const queueOptionsSchema = z.object({
  afterAction: z.enum(AFTER_ACTIONS).default("nothing"),
  autoApprove: z.boolean().default(false),
  budgetMinutes: z.number().int().min(5).max(720).default(120),
  coolResumeTempC: z.number().int().min(40).max(85).default(70),
  coolStartTempC: z.number().int().min(50).max(95).default(83),
  idleMinutes: z.number().int().min(1).max(60).default(3),
  maxCoolWaitMinutes: z.number().int().min(1).max(60).default(10),
  maxTriesOnCamera: z.number().int().min(1).max(10).default(5),
  maxTriesShared: z.number().int().min(1).max(10).default(3),
  /** Opt-in black fullscreen overlay while the queue runs (off by default). Never turns displays off or uses SC_MONITORPOWER. */
  screensOffEnabled: z.boolean().default(false),
});
export type QueueOptions = z.infer<typeof queueOptionsSchema>;

export const DEFAULT_QUEUE_OPTIONS: QueueOptions = queueOptionsSchema.parse({});

export interface QueueEntry {
  episodeId: EpisodeId;
  id: string;
  languages: Language[];
  shotId?: ShotId | undefined;
}

export interface NeedsReviewItem {
  language: Language | null;
  reason: string;
  shotId: ShotId;
  title: string;
}

export interface EpisodeRunSummary {
  episodeId: EpisodeId;
  finished: Language[];
  needsReview: NeedsReviewItem[];
}

export interface RunSummary {
  afterActionTaken: AfterAction | "cancelled" | "skipped_input" | "skipped_stopped";
  autoApprovedShots: number;
  coolingPauses: number;
  coolingSeconds: number;
  endedAt: number;
  episodes: EpisodeRunSummary[];
  maxTempC: number | null;
  startedAt: number;
  stoppedReason: string | null;
}

export interface QueueCurrent {
  episodeId: EpisodeId;
  language: Language | null;
  shotId: ShotId;
  tryNumber: number;
}

export interface RenderQueueState {
  current: QueueCurrent | null;
  entries: QueueEntry[];
  isCooling: boolean;
  lastTemperatureC: number | null;
  options: QueueOptions;
  startedAt: number | null;
  state: "idle" | "running" | "cooling" | "countdown";
  summaries: RunSummary[];
}

export interface PowerControl {
  getIdleSeconds: () => number;
  /** Keeps the system awake while rendering; never sends SC_MONITORPOWER. */
  keepAwake: (on: boolean) => void;
  runAfterAction: (action: AfterAction) => Promise<void>;
  /** Shows or hides the opt-in black fullscreen overlay while the queue runs. Never turns displays off. */
  setBlackScreen?: (on: boolean, idleMinutes?: number) => void;
}

export interface QualityResult {
  ok: boolean;
  reason?: string | undefined;
}

export interface QueueStore {
  read: () => { entries: QueueEntry[]; options: QueueOptions; summaries: RunSummary[] };
  write: (data: { entries: QueueEntry[]; options: QueueOptions; summaries: RunSummary[] }) => void;
}

export interface RenderQueueOptions {
  /** Override countdown seconds before after-queue action (default 60s). */
  countdownSeconds?: number;
  db: Database;
  isSendingPost: () => boolean;
  now?: () => number;
  onChange?: (state: RenderQueueState) => void;
  pollMs?: number;
  power: PowerControl;
  qualityCheck: (file: string, frames: number) => Promise<QualityResult>;
  readTempC: () => Promise<number | null>;
  sleep?: (ms: number, signal: AbortSignal) => Promise<void>;
  store?: QueueStore;
  takes: TakeMaker;
  video: VideoMaker;
}

const MAX_SUMMARIES = 30;
const INPUT_GUARD_SECONDS = 300;
const BUSY = "The render queue is already running.";

const defaultSleep = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new Error("stopped"));
      return;
    }
    const timer = setTimeout(() => {
      resolve();
    }, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new Error("stopped"));
      },
      { once: true },
    );
  });

const spokenLanguagesOf = (db: Database, episodeId: EpisodeId, languages: readonly Language[]) => {
  const episode = mustFindEpisode(db, episodeId);
  const story = mustFindStory(db, episode.storyId);
  const speech = listSpeech(db, story.id, story.languages);
  return [
    ...new Set(
      languages.map(
        (language) => speech.find((entry) => entry.language === language)?.spokenIn ?? language,
      ),
    ),
  ];
};

const isLanguage = (value: string): value is Language =>
  LANGUAGES.some((language) => language === value);

interface Target {
  key: string;
  language: Language | null;
  maxTries: number;
  shotId: ShotId;
  title: string;
}

/** Coordinates queued shot-video rendering, cooling pauses, quality checks, assembly, and safe after-queue actions. */
export const createRenderQueue = ({
  countdownSeconds = 60,
  db,
  isSendingPost,
  now = Date.now,
  onChange,
  pollMs = 5000,
  power,
  qualityCheck,
  readTempC,
  sleep = defaultSleep,
  store,
  takes,
  video,
}: RenderQueueOptions) => {
  const initial = store?.read() ?? {
    entries: [],
    options: { ...DEFAULT_QUEUE_OPTIONS },
    summaries: [],
  };
  let entries: QueueEntry[] = [...initial.entries];
  let options: QueueOptions = queueOptionsSchema.parse(initial.options);
  let summaries: RunSummary[] = [...initial.summaries];
  let runState: RenderQueueState["state"] = "idle";
  let current: QueueCurrent | null = null;
  let lastTemperatureC: number | null = null;
  let startedAt: number | null = null;
  let stoppedByUser = false;
  let mustCoolBeforeNext = false;
  const wasStopped = (): boolean => stoppedByUser;
  let cancel: (() => void) | undefined;

  const persist = (): void => {
    store?.write({ entries, options, summaries });
  };

  const snapshot = (): RenderQueueState => ({
    current,
    entries: [...entries],
    isCooling: runState === "cooling",
    lastTemperatureC,
    options: { ...options },
    startedAt,
    state: runState,
    summaries: [...summaries],
  });

  const syncBlackScreen = (): void => {
    power.setBlackScreen?.(runState !== "idle" && options.screensOffEnabled, options.idleMinutes);
  };

  const emit = (): void => {
    persist();
    onChange?.(snapshot());
  };

  const recordTemp = (summary: RunSummary, temp: number | null): number | null => {
    if (temp !== null) {
      lastTemperatureC = temp;
      summary.maxTempC = summary.maxTempC === null ? temp : Math.max(summary.maxTempC, temp);
    }
    return temp;
  };

  const waitForTakeIdle = async (signal: AbortSignal, summary: RunSummary): Promise<void> => {
    let lastTempCheck = now();
    while (takes.state().state === "making") {
      await sleep(Math.min(pollMs, 50), signal);
      if (now() - lastTempCheck >= pollMs) {
        lastTempCheck = now();
        const temp = recordTemp(summary, await readTempC());
        // Remember peak heat across the render even if it cools slightly before finishing.
        if (temp !== null && temp >= options.coolStartTempC) {
          mustCoolBeforeNext = true;
        }
      }
    }
  };

  const waitForVideoIdle = async (signal: AbortSignal): Promise<void> => {
    const sampleId = entries[0]?.episodeId;
    if (!sampleId) {
      return;
    }
    while ((await video.read(sampleId)).job.state === "making") {
      await sleep(Math.min(pollMs, 50), signal);
    }
  };

  const coolIfNeeded = async (summary: RunSummary, signal: AbortSignal): Promise<boolean> => {
    const temp = recordTemp(summary, await readTempC());
    const wasHot = mustCoolBeforeNext;
    mustCoolBeforeNext = false;
    if (temp === null) {
      return true;
    }
    if (wasHot ? temp <= options.coolResumeTempC : temp < options.coolStartTempC) {
      return true;
    }
    summary.coolingPauses += 1;
    const coolStart = now();
    runState = "cooling";
    emit();
    const maxWaitMs = options.maxCoolWaitMinutes * 60_000;
    while (now() - coolStart < maxWaitMs) {
      await sleep(pollMs, signal);
      const nextTemp = recordTemp(summary, await readTempC());
      if (nextTemp !== null && nextTemp <= options.coolResumeTempC) {
        summary.coolingSeconds += Math.round((now() - coolStart) / 1000);
        runState = "running";
        emit();
        return true;
      }
    }
    summary.coolingSeconds += Math.round((now() - coolStart) / 1000);
    summary.stoppedReason = `Graphics card stayed at or above ${String(options.coolStartTempC)} C for ${String(options.maxCoolWaitMinutes)} minutes`;
    return false;
  };

  const collectTargets = (
    entry: QueueEntry,
  ): { needsReview: NeedsReviewItem[]; targets: Target[] } => {
    const spoken = spokenLanguagesOf(db, entry.episodeId, entry.languages);
    const states = listTakes(db, entry.episodeId).filter(
      ({ shotId }) => entry.shotId === undefined || shotId === entry.shotId,
    );
    const targets: Target[] = [];
    const needsReview: NeedsReviewItem[] = [];
    for (const shot of states) {
      if (shot.kind === "picture") {
        continue;
      }
      if (shot.kind === "unclear") {
        needsReview.push({
          language: null,
          reason: "Two visible speakers need a choice",
          shotId: shot.shotId,
          title: shot.title,
        });
        continue;
      }
      const versions =
        shot.kind === "shared"
          ? shot.versions.filter((version) => version.language === null)
          : shot.versions.filter(
              (version) => version.language !== null && spoken.includes(version.language),
            );
      for (const version of versions) {
        if (version.approvedTake) {
          continue;
        }
        if (version.waitingFor !== null || version.key === null) {
          needsReview.push({
            language: version.language,
            reason: version.waitingFor ?? "Not ready yet",
            shotId: shot.shotId,
            title: shot.title,
          });
          continue;
        }
        targets.push({
          key: version.key,
          language: version.language,
          maxTries: shot.kind === "shared" ? options.maxTriesShared : options.maxTriesOnCamera,
          shotId: shot.shotId,
          title: shot.title,
        });
      }
    }
    return { needsReview, targets };
  };

  const tryTarget = async (
    entry: QueueEntry,
    target: Target,
    tryNumber: number,
    summary: RunSummary,
    signal: AbortSignal,
  ): Promise<{ approved: boolean; reason?: string }> => {
    current = {
      episodeId: entry.episodeId,
      language: target.language,
      shotId: target.shotId,
      tryNumber,
    };
    emit();
    const beforeIds = new Set(
      listTakes(db, entry.episodeId)
        .find((shot) => shot.shotId === target.shotId)
        ?.versions.find((version) => version.language === target.language)
        ?.takes.map(({ id }) => id) ?? [],
    );
    const result = takes.make({
      episodeId: entry.episodeId,
      language: target.language,
      shotId: target.shotId,
    });
    if (!result.ok) {
      return { approved: false, reason: result.problem };
    }
    await waitForTakeIdle(signal, summary);
    const state = takes.state();
    if (state.state === "failed") {
      return { approved: false, reason: state.problem };
    }
    const afterTakes =
      listTakes(db, entry.episodeId)
        .find((shot) => shot.shotId === target.shotId)
        ?.versions.find((version) => version.language === target.language)?.takes ?? [];
    const created = afterTakes.find((take) => !beforeIds.has(take.id));
    if (!created) {
      return { approved: false, reason: "No take was saved" };
    }
    const file = await takes.find(created.id);
    if (!file) {
      return { approved: false, reason: "Take video file is missing" };
    }
    const check = await qualityCheck(file, created.frames);
    if (!check.ok) {
      return { approved: false, reason: check.reason ?? "Quality check failed" };
    }
    if (!options.autoApprove) {
      return { approved: false, reason: "Waiting for approval" };
    }
    approveShotTake(db, entry.episodeId, created.id);
    summary.autoApprovedShots += 1;
    return { approved: true };
  };

  const runEntry = async (
    entry: QueueEntry,
    summary: RunSummary,
    signal: AbortSignal,
  ): Promise<boolean> => {
    const budgetEnd = now() + options.budgetMinutes * 60_000;
    const { needsReview, targets } = collectTargets(entry);
    const episodeSummary: EpisodeRunSummary = {
      episodeId: entry.episodeId,
      finished: [],
      needsReview: [...needsReview],
    };
    const pending = targets.map((target) => ({ reason: "", target, tries: 0 }));

    while (pending.length > 0 && now() < budgetEnd) {
      const next = pending.shift();
      if (!next) {
        break;
      }
      if (!(await coolIfNeeded(summary, signal))) {
        episodeSummary.needsReview.push({
          language: next.target.language,
          reason: summary.stoppedReason ?? "Too hot",
          shotId: next.target.shotId,
          title: next.target.title,
        });
        summary.episodes.push(episodeSummary);
        return false;
      }
      next.tries += 1;
      const attempt = await tryTarget(entry, next.target, next.tries, summary, signal);
      if (attempt.approved) {
        continue;
      }
      next.reason = attempt.reason ?? "Needs review";
      if (
        options.autoApprove &&
        next.tries < next.target.maxTries &&
        next.reason !== "Waiting for approval"
      ) {
        pending.push(next);
      } else {
        episodeSummary.needsReview.push({
          language: next.target.language,
          reason: next.reason,
          shotId: next.target.shotId,
          title: next.target.title,
        });
      }
    }

    for (const leftover of pending) {
      episodeSummary.needsReview.push({
        language: leftover.target.language,
        reason: "Time budget used up",
        shotId: leftover.target.shotId,
        title: leftover.target.title,
      });
    }

    if (entry.shotId === undefined) {
      for (const language of entry.languages) {
        if (missingTakes(db, entry.episodeId, language).length === 0) {
          const made = video.make(entry.episodeId, language);
          if (made.ok) {
            await waitForVideoIdle(signal);
            const state = await video.read(entry.episodeId, language);
            if (state.video?.isCurrent) {
              episodeSummary.finished.push(language);
            }
          }
        }
      }
    }

    summary.episodes.push(episodeSummary);
    return true;
  };

  const runAfterQueue = async (
    summary: RunSummary,
    signal: AbortSignal,
  ): Promise<RunSummary["afterActionTaken"]> => {
    if (stoppedByUser) {
      return "skipped_stopped";
    }
    while (isSendingPost()) {
      await sleep(Math.min(pollMs, 100), signal);
    }
    const action = options.afterAction;
    if (action === "nothing") {
      return "nothing";
    }
    if (power.getIdleSeconds() < INPUT_GUARD_SECONDS) {
      return "skipped_input";
    }
    runState = "countdown";
    emit();
    const startIdle = power.getIdleSeconds();
    for (let second = 0; second < countdownSeconds; second += 1) {
      await sleep(1000, signal);
      if (power.getIdleSeconds() < startIdle) {
        return "cancelled";
      }
    }
    await power.runAfterAction(action);
    return action;
  };

  const executeRun = async (signal: AbortSignal): Promise<void> => {
    const start = now();
    startedAt = start;
    stoppedByUser = false;
    mustCoolBeforeNext = false;
    runState = "running";
    const summary: RunSummary = {
      afterActionTaken: "nothing",
      autoApprovedShots: 0,
      coolingPauses: 0,
      coolingSeconds: 0,
      endedAt: start,
      episodes: [],
      maxTempC: null,
      startedAt: start,
      stoppedReason: null,
    };
    power.keepAwake(true);
    syncBlackScreen();
    emit();
    try {
      const queue = [...entries];
      for (const entry of queue) {
        const keepGoing = await runEntry(entry, summary, signal);
        if (!keepGoing) {
          break;
        }
      }
      summary.afterActionTaken = await runAfterQueue(summary, signal);
    } catch (error) {
      if (wasStopped()) {
        summary.afterActionTaken = "skipped_stopped";
        summary.stoppedReason = "Stopped by user";
      } else {
        summary.stoppedReason = error instanceof Error ? error.message : String(error);
      }
    } finally {
      power.keepAwake(false);
      summary.endedAt = now();
      summaries = [summary, ...summaries].slice(0, MAX_SUMMARIES);
      current = null;
      startedAt = null;
      runState = "idle";
      cancel = undefined;
      syncBlackScreen();
      emit();
    }
  };

  return {
    add: (input: {
      episodeId: EpisodeId;
      languages?: Language[] | undefined;
      shotId?: ShotId | undefined;
    }): QueueEntry => {
      const episode = mustFindEpisode(db, input.episodeId);
      const story = mustFindStory(db, episode.storyId);
      const requested = input.languages?.filter(isLanguage) ?? [...story.languages];
      const entry: QueueEntry = {
        episodeId: input.episodeId,
        id: randomUUID(),
        languages: requested.length > 0 ? requested : [...story.languages],
        ...(input.shotId ? { shotId: input.shotId } : {}),
      };
      entries = [...entries, entry];
      emit();
      return entry;
    },
    list: () => [...entries],
    move: (id: string, toIndex: number): QueueEntry[] => {
      const from = entries.findIndex((entry) => entry.id === id);
      if (from === -1) {
        throw new Error("This queue entry no longer exists");
      }
      const next = [...entries];
      const [item] = next.splice(from, 1);
      if (item) {
        const clamped = Math.max(0, Math.min(next.length, toIndex));
        next.splice(clamped, 0, item);
        entries = next;
        emit();
      }
      return [...entries];
    },
    remove: (id: string): QueueEntry[] => {
      entries = entries.filter((entry) => entry.id !== id);
      emit();
      return [...entries];
    },
    setAfter: (afterAction: AfterAction): QueueOptions => {
      options = { ...options, afterAction };
      emit();
      return { ...options };
    },
    setOptions: (change: Partial<QueueOptions>): QueueOptions => {
      options = queueOptionsSchema.parse({ ...options, ...change });
      syncBlackScreen();
      emit();
      return { ...options };
    },
    start: (
      overrides: Partial<
        Pick<QueueOptions, "afterAction" | "autoApprove" | "screensOffEnabled">
      > = {},
    ): Problem | { ok: true } => {
      if (cancel) {
        return { ok: false, problem: BUSY };
      }
      if (entries.length === 0) {
        return { ok: false, problem: "Add an episode or shot to the queue first." };
      }
      options = queueOptionsSchema.parse({ ...options, ...overrides });
      cancel = runAbortable(
        (signal) => executeRun(signal),
        () => undefined,
        () => undefined,
      );
      return { ok: true };
    },
    status: snapshot,
    stop: (): void => {
      if (cancel) {
        stoppedByUser = true;
        power.setBlackScreen?.(false, options.idleMinutes);
        takes.stop();
        video.stop();
        cancel();
      }
    },
    summary: (index = 0): RunSummary | null => summaries[index] ?? null,
  };
};

export type RenderQueue = ReturnType<typeof createRenderQueue>;
