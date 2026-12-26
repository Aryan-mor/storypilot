import { useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { JobRunning } from "@/components/job-progress";
import { ProblemText } from "@/components/problem-text";
import { StickyActions } from "@/components/sticky-actions";
import { problemOf } from "@/lib/command-result";
import type { CommandOutput } from "@packages/core/commands";
import type { Problem } from "@packages/core/problem";
import { Button } from "@packages/ui/components/button";
import type { RecorderState } from "../../../../shared/voice";
import { useRecorderState } from "./use-recorder-state";
import { VoicePart } from "./voice-part";

type Parts = CommandOutput<"voice.get">;

interface HeardRecording {
  key: string;
  recordingId: string;
}

/** What waits for approval, once everything that can be recorded now is there. */
const toApprove = (parts: Parts): HeardRecording[] =>
  parts.some(({ recording, waitingFor }) => !recording && !waitingFor)
    ? []
    : parts.flatMap(({ key, recording, waitingFor }) =>
        recording && !recording.approvedAt && !waitingFor
          ? [{ key, recordingId: recording.id }]
          : [],
      );

interface VoicePanelProps {
  episodeId: string;
  onChanged: () => Promise<void>;
  onOpenScript: () => void;
  parts: Parts;
  savedRecorder: RecorderState;
}

export const VoicePanel = ({
  episodeId,
  onChanged,
  onOpenScript,
  parts,
  savedRecorder,
}: VoicePanelProps) => {
  const recorder = useRecorderState(savedRecorder);
  const [problem, setProblem] = useState("");
  const isBusy = recorder.state === "recording";
  const isHere = recorder.state !== "idle" && recorder.episodeId === episodeId;

  const run = async (work: Promise<Problem | { ok: true }>): Promise<string> => {
    const nextProblem = problemOf(await work);
    await onChanged();
    return nextProblem;
  };

  const finish = async (work: Promise<Problem | { ok: true }>): Promise<void> => {
    setProblem(await run(work));
  };

  const approve = (recordings: HeardRecording[]): void => {
    void finish(window.storypilot.voice.approve({ episodeId, recordings }));
  };

  if (parts.length === 0) {
    return (
      <EmptyState
        action={
          <Button onClick={onOpenScript} size="sm" variant="outline">
            Go to the script
          </Button>
        }
      >
        Write the script first.
      </EmptyState>
    );
  }

  const missing = parts.filter(({ recording }) => !recording);
  const canRecord = missing.some(({ waitingFor }) => !waitingFor);
  const unapproved = toApprove(parts);

  return (
    <section aria-label="Voice" className="space-y-4">
      <div className="flex min-h-8 items-center justify-between gap-6">
        <p className="text-sm text-pretty text-muted-foreground">
          The service that you chose for voice speaks the lines, and each part uses at least one
          request. The narrator has the voice that you chose under Connections. Listen to each part
          before you approve it.
        </p>
        {missing.length > 0 ? (
          <Button
            className="shrink-0"
            disabled={isBusy || !canRecord}
            onClick={() => {
              void finish(window.storypilot.voice.record({ episodeId }));
            }}
            size="sm"
            variant="outline"
          >
            Record all
          </Button>
        ) : null}
      </div>
      {recorder.state === "recording" ? (
        <JobRunning
          onStop={() => {
            void window.storypilot.voice.stop();
          }}
          text={isHere ? `Recording ${recorder.title}` : "Recording another episode"}
        />
      ) : null}
      <ProblemText problem={problem} />
      {recorder.state === "failed" && isHere ? <ProblemText problem={recorder.problem} /> : null}
      <ul className="divide-y rounded-xl border bg-card shadow-panel">
        {parts.map((part, index) => {
          const { key, recording } = part;
          return (
            // Two parts that say the same have the same key.
            <VoicePart
              isBusy={isBusy}
              isRecording={recorder.state === "recording" && isHere && recorder.key === key}
              key={`${key}-${index}`}
              onApprove={() => {
                if (recording) {
                  approve([{ key, recordingId: recording.id }]);
                }
              }}
              onContinue={() => {
                void finish(window.storypilot.voice.record({ episodeId, key, mode: "continue" }));
              }}
              onRecordAgain={() =>
                run(window.storypilot.voice.record({ episodeId, key, mode: "again" }))
              }
              part={part}
            />
          );
        })}
      </ul>
      {unapproved.length > 0 ? (
        <StickyActions>
          <Button
            onClick={() => {
              approve(unapproved);
            }}
          >
            Approve all
          </Button>
        </StickyActions>
      ) : null}
    </section>
  );
};
