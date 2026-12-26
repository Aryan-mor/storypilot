import { ActionMenu } from "@/components/action-menu";
import { ApprovalBadge } from "@/components/approval-badge";
import { ConfirmForm } from "@/components/confirm-form";
import { FormDialog } from "@/components/form-dialog";
import type { CommandOutput } from "@packages/core/commands";
import { Button } from "@packages/ui/components/button";
import { RecordingPlayer } from "./recording-player";

interface VoicePartProps {
  isBusy: boolean;
  isRecording: boolean;
  onApprove: () => void;
  /** Records the lines that the draft is missing. */
  onContinue: () => void;
  /** Returns the problem, or an empty text when the recording started. */
  onRecordAgain: () => Promise<string>;
  part: CommandOutput<"voice.get">[number];
}

/** The lines of one part, with their recording to listen to and approve. */
export const VoicePart = ({
  isBusy,
  isRecording,
  onApprove,
  onContinue,
  onRecordAgain,
  part,
}: VoicePartProps) => {
  const { draft, draftLines, lines, recording, title, waitingFor } = part;
  const missing = waitingFor ?? "Not recorded yet.";

  return (
    <li aria-label={title} className="space-y-3 p-4">
      <div className="flex min-h-8 items-center gap-3">
        <h2 className="mr-auto text-sm font-medium">{title}</h2>
        {recording ? <ApprovalBadge approvedAt={recording.approvedAt} /> : null}
        {recording || draft ? (
          <ActionMenu
            actions={[
              {
                dialog: (control) => (
                  <FormDialog
                    control={control}
                    description="This uses at least one request and starts over. The new recording replaces the old one once every line is there, and needs your approval."
                    title={`Record ${title.toLowerCase()} again`}
                  >
                    {(finish) => (
                      <ConfirmForm
                        buttonText="Record again"
                        onSubmit={async () => finish(await onRecordAgain())}
                      />
                    )}
                  </FormDialog>
                ),
                isDisabled: isBusy || waitingFor !== null,
                label: "Record again",
              },
            ]}
            name={title}
          />
        ) : null}
      </div>
      <div className="space-y-2">
        {lines.map(({ name, style, text, voice }, index) => (
          <div key={index}>
            <p className="text-xs text-muted-foreground">
              <bdi className="font-medium text-foreground">{name ?? "Narrator"}</bdi>
              {voice ? (
                <>
                  , <bdi>{voice}</bdi>
                </>
              ) : null}{" "}
              ({style})
            </p>
            <p className="text-left" dir="auto">
              {text}
            </p>
          </div>
        ))}
      </div>
      {recording ? (
        <div className="flex flex-wrap items-center gap-3">
          <RecordingPlayer files={recording.files} key={recording.id} title={title} />
          {recording.approvedAt ? null : (
            <Button disabled={waitingFor !== null} onClick={onApprove} size="sm" variant="outline">
              Approve
            </Button>
          )}
        </div>
      ) : null}
      {draft ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-xs text-muted-foreground">
            {draftLines} of {lines.length} lines of a new recording are there.
          </p>
          <Button
            disabled={isBusy || waitingFor !== null}
            onClick={onContinue}
            size="sm"
            variant="outline"
          >
            Continue
          </Button>
        </div>
      ) : null}
      {isRecording || (!recording && !draft) ? (
        <p className="text-xs text-muted-foreground">{isRecording ? "Recording now." : missing}</p>
      ) : null}
    </li>
  );
};
