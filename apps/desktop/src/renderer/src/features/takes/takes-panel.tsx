import { useState } from "react";
import { ApprovalBadge } from "@/components/approval-badge";
import { JobRunning } from "@/components/job-progress";
import { ProblemText } from "@/components/problem-text";
import { SavedPicture } from "@/components/saved-picture";
import { problemOf } from "@/lib/command-result";
import type { CommandOutput } from "@packages/core/commands";
import type { Problem } from "@packages/core/problem";
import { languageName, type Language } from "@packages/db/episodes/languages";
import { Button } from "@packages/ui/components/button";
import { Input } from "@packages/ui/components/input";
import type {
  ShotTakeState,
  ShotVersionState,
  TakeJob,
  TakesState,
} from "../../../../shared/takes";
import { TakePlayer } from "./take-player";
import { useTakeJob } from "./use-take-job";

const TAKE_FPS = 24;

const progressLabel = (job: TakeJob, episodeId: string): string => {
  if (job.state !== "making" || job.episodeId !== episodeId) {
    return "Making a shot video for another episode";
  }
  const { progress } = job;
  if (progress.step === "waiting") {
    return progress.reason;
  }
  const percent = Math.round(progress.share * 100);
  const label: Record<typeof progress.step, string> = {
    loading: "Loading model",
    moving: "Animating shot",
    refining: "Refining frames",
    saving: "Saving clip",
  };
  return `${label[progress.step]} (${String(percent)}%)`;
};

const kindLabel = (kind: ShotTakeState["kind"]): string => {
  switch (kind) {
    case "shared": {
      return "Shared";
    }
    case "onCamera": {
      return "On camera";
    }
    case "picture": {
      return "Uses picture";
    }
  }
};

interface VersionCardProps {
  episodeId: string;
  isBusy: boolean;
  onRun: (work: Promise<Problem | { ok: true }>) => Promise<void>;
  shot: ShotTakeState;
  version: ShotVersionState;
}

const modeLabel = (mode: ShotVersionState["mode"]): string => {
  switch (mode) {
    case "model": {
      return "Model voice";
    }
    case "recording": {
      return "Our recording";
    }
    case "shared": {
      return "Shared silent motion";
    }
    case null: {
      return "";
    }
  }
};

const VersionCard = ({ episodeId, isBusy, onRun, shot, version }: VersionCardProps) => {
  const label = version.language ? languageName(version.language) : "All languages";
  const modeText = modeLabel(version.mode);
  const canMake = version.waitingFor === null && version.key !== null;

  return (
    <div className="space-y-3 rounded-lg border bg-muted/20 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium">{label}</span>
          {modeText ? <span className="text-xs text-muted-foreground">{modeText}</span> : null}
          <ApprovalBadge
            approvedAt={
              version.approvedTake === null || version.approvedTake.approvedAt === null
                ? null
                : new Date(version.approvedTake.approvedAt)
            }
          />
        </div>
        {canMake ? (
          <Button
            disabled={isBusy}
            onClick={() => {
              void onRun(
                window.storypilot.takes.make({
                  episodeId,
                  language: version.language,
                  shotId: shot.shotId,
                }),
              );
            }}
            size="sm"
            variant={version.takes.length === 0 ? "default" : "outline"}
          >
            {version.takes.length === 0 ? "Generate video" : "Retry (new seed)"}
          </Button>
        ) : null}
      </div>
      {version.lines.length > 0 ? (
        <p className="text-xs text-muted-foreground" dir="auto">
          {version.lines.map(({ text }) => text).join(" ")}
        </p>
      ) : null}
      {version.waitingFor ? (
        <p className="text-xs text-amber-700 dark:text-amber-400">{version.waitingFor}</p>
      ) : null}
      {version.takes.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {version.takes.map((take) => (
            <div
              className="space-y-2 rounded-lg border bg-background p-2.5 shadow-panel"
              key={take.id}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-muted-foreground">
                  Seed {String(take.seed)} · {(take.frames / TAKE_FPS).toFixed(1)}s
                </span>
                <ApprovalBadge
                  approvedAt={take.approvedAt === null ? null : new Date(take.approvedAt)}
                />
              </div>
              <TakePlayer takeId={take.id} title={`${shot.title} (${label})`} />
              <div className="flex flex-wrap gap-2">
                {take.isApproved ? null : (
                  <Button
                    disabled={isBusy}
                    onClick={() => {
                      void onRun(window.storypilot.takes.approve({ episodeId, takeId: take.id }));
                    }}
                    size="sm"
                  >
                    Approve
                  </Button>
                )}
                <Button
                  disabled={isBusy}
                  onClick={() => {
                    void onRun(window.storypilot.takes.delete({ episodeId, takeId: take.id }));
                  }}
                  size="sm"
                  variant="ghost"
                >
                  Delete
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
};

interface ShotTakeCardProps {
  characters: CommandOutput<"characters.list">;
  episodeId: string;
  isBusy: boolean;
  onRun: (work: Promise<Problem | { ok: true }>) => Promise<void>;
  shot: ShotTakeState;
  spokenLanguage: Language;
}

const ShotTakeCard = ({
  characters,
  episodeId,
  isBusy,
  onRun,
  shot,
  spokenLanguage,
}: ShotTakeCardProps) => {
  const [movement, setMovement] = useState(shot.movement);
  const nameOf = (id: string): string => characters.find((person) => person.id === id)?.name ?? id;
  const shownVersions =
    shot.kind === "onCamera"
      ? shot.versions.filter(({ language }) => language === spokenLanguage)
      : shot.versions;

  return (
    <article className="space-y-3 rounded-xl border p-4 shadow-panel">
      <div className="flex flex-wrap items-start gap-4">
        {shot.picture ? (
          <SavedPicture
            alt={shot.title}
            className="aspect-[9/16] w-20 shrink-0 rounded-md border object-cover"
            key={shot.picture}
            name={shot.picture}
          />
        ) : null}
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold">{shot.title}</h3>
              <span className="rounded-md border px-1.5 py-0.5 text-xs text-muted-foreground">
                {kindLabel(shot.kind)}
              </span>
            </div>
            <Button
              disabled={isBusy}
              onClick={() => {
                void onRun(
                  window.storypilot.run("scripts.setShotVisual", {
                    shotId: shot.shotId,
                    visual: shot.usesPicture ? "video" : "picture",
                  }),
                );
              }}
              size="sm"
              variant="outline"
            >
              {shot.usesPicture ? "Use video" : "Use the picture"}
            </Button>
          </div>
          {shot.usesPicture ? (
            <p className="text-xs text-muted-foreground">
              This shot keeps its still picture with a moving camera.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  aria-label={`Movement for ${shot.title}`}
                  className="min-w-[14rem] flex-1"
                  onChange={(event) => {
                    setMovement(event.target.value);
                  }}
                  placeholder="Small movement (e.g. She blinks slowly and takes a quiet breath)"
                  value={movement}
                />
                <Button
                  disabled={isBusy || movement.trim() === shot.movement}
                  onClick={() => {
                    void onRun(
                      window.storypilot.run("scripts.setShotMovement", {
                        movement: movement.trim(),
                        shotId: shot.shotId,
                      }),
                    );
                  }}
                  size="sm"
                  variant="outline"
                >
                  Save movement
                </Button>
              </div>
              {shot.speakers.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-muted-foreground">Visible speaker:</span>
                  <Button
                    disabled={isBusy}
                    onClick={() => {
                      void onRun(
                        window.storypilot.run("scripts.setShotSpeaker", {
                          shotId: shot.shotId,
                          speaker: "nobody",
                        }),
                      );
                    }}
                    size="sm"
                    variant={shot.kind === "shared" ? "default" : "outline"}
                  >
                    Nobody (shared)
                  </Button>
                  {shot.speakers.map((id) => (
                    <Button
                      disabled={isBusy}
                      key={id}
                      onClick={() => {
                        void onRun(
                          window.storypilot.run("scripts.setShotSpeaker", {
                            shotId: shot.shotId,
                            speaker: id,
                          }),
                        );
                      }}
                      size="sm"
                      variant={shot.speaker === id ? "default" : "outline"}
                    >
                      {nameOf(id)}
                    </Button>
                  ))}
                  <Button
                    disabled={isBusy}
                    onClick={() => {
                      void onRun(
                        window.storypilot.run("scripts.setShotSpeaker", {
                          shotId: shot.shotId,
                          speaker: "script",
                        }),
                      );
                    }}
                    size="sm"
                    variant="ghost"
                  >
                    From script
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
      {shot.warning === null ? null : (
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 text-xs text-amber-700 dark:text-amber-400">
            {shot.warning}
          </p>
          <Button
            disabled={isBusy}
            onClick={() => {
              void onRun(
                window.storypilot.run("scripts.splitShotBySpeaker", {
                  episodeId,
                  shotId: shot.shotId,
                }),
              );
            }}
            size="sm"
            variant="outline"
          >
            Split by speaker
          </Button>
        </div>
      )}
      {shownVersions.map((version) => (
        <VersionCard
          episodeId={episodeId}
          isBusy={isBusy}
          key={version.language ?? "shared"}
          onRun={onRun}
          shot={shot}
          version={version}
        />
      ))}
    </article>
  );
};

interface TakesPanelProps {
  characters: CommandOutput<"characters.list">;
  episodeId: string;
  language: Language;
  onChanged: () => Promise<void>;
  saved: TakesState;
  speech: CommandOutput<"stories.getSpeech">;
}

export const TakesPanel = ({
  characters,
  episodeId,
  language,
  onChanged,
  saved,
  speech,
}: TakesPanelProps) => {
  const job = useTakeJob(episodeId, saved);
  const [problem, setProblem] = useState("");
  const isBusy = job.state === "making";
  const spokenIn = speech.find((entry) => entry.language === language)?.spokenIn ?? language;

  const run = async (work: Promise<Problem | { ok: true }>): Promise<void> => {
    setProblem(problemOf(await work));
    await onChanged();
  };

  const shared = saved.shots.filter(({ kind }) => kind === "shared");
  const onCamera = saved.shots.filter(({ kind }) => kind === "onCamera");
  const other = saved.shots.filter(({ kind }) => kind === "picture");

  const section = (title: string, description: string, list: ShotTakeState[]) =>
    list.length > 0 ? (
      <div className="space-y-3">
        <div>
          <h3 className="text-sm font-semibold">{title}</h3>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
        {list.map((shot) => (
          <ShotTakeCard
            characters={characters}
            episodeId={episodeId}
            isBusy={isBusy}
            key={`${shot.shotId}-${shot.movement}`}
            onRun={run}
            shot={shot}
            spokenLanguage={spokenIn}
          />
        ))}
      </div>
    ) : null;

  return (
    <section aria-label="Shot videos" className="space-y-5">
      <p className="text-sm text-pretty text-muted-foreground">
        Generate, preview and approve short videos for each shot using WanGP on this computer.
        Shared shots are approved once for all languages; on-camera shots are approved per spoken
        language.
      </p>
      {spokenIn !== language ? (
        <p className="text-sm text-muted-foreground">
          {languageName(language)} uses the on-camera videos of {languageName(spokenIn)} with{" "}
          {languageName(language)} subtitles.
        </p>
      ) : null}
      {isBusy ? (
        <JobRunning
          onStop={() => {
            void window.storypilot.takes.stop();
          }}
          text={progressLabel(job, episodeId)}
        />
      ) : null}
      <ProblemText problem={problem} />
      {job.state === "failed" && job.episodeId === episodeId ? (
        <ProblemText problem={job.problem} />
      ) : null}
      {saved.shots.length === 0 ? (
        <p className="text-sm text-muted-foreground">Write and approve the script first.</p>
      ) : (
        <>
          {section(
            "Needs choice or picture",
            "Two-speaker shots waiting for a choice, and shots set to keep their still picture.",
            other,
          )}
          {section(
            "Shared shots",
            "Nobody speaks on camera. One approved video is reused across every language.",
            shared,
          )}
          {section(
            `On-camera shots (${languageName(spokenIn)})`,
            "One character speaks on camera. Approve a video for this spoken language.",
            onCamera,
          )}
        </>
      )}
    </section>
  );
};
