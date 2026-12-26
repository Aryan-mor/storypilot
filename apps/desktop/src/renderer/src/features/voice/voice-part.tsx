import { ActionMenu, type MenuAction } from "@/components/action-menu";
import { ApprovalBadge } from "@/components/approval-badge";
import { ConfirmForm } from "@/components/confirm-form";
import { FormDialog } from "@/components/form-dialog";
import { ProblemText } from "@/components/problem-text";
import type { CommandOutput } from "@packages/core/commands";
import { Button } from "@packages/ui/components/button";
import { RecordingPlayer } from "./recording-player";

const REPLACES =
  "The new recording replaces the old one once every line is there, and needs your approval.";
const TOGETHER =
  "Gemini speech from Google can speak all these lines in one request. The app often cannot tell such lines apart, and then the part has to be recorded again. Other services still use one request for each line.";

interface VoicePartProps {
  isBusy: boolean;
  isRecording: boolean;
  onApprove: () => void;
  /** Records the lines that the draft is missing. */
  onContinue: () => void;
  /** Returns the problem, or an empty text when the recording started. */
  onRecord: (mode: "again" | "together") => Promise<string>;
  part: CommandOutput<"voice.get">[number];
}

/** The lines of one part, with their recording to listen to and approve. */
export const VoicePart = ({
  isBusy,
  isRecording,
  onApprove,
  onContinue,
  onRecord,
  part,
}: VoicePartProps) => {
  const { draft, draftLines, lines, recording, title, waitingFor } = part;
  const missing = waitingFor ?? "Not recorded yet.";
  const isLocked = isBusy || waitingFor !== null;

  const recordAction = (
    label: string,
    mode: "again" | "together",
    description: string,
  ): MenuAction => ({
    dialog: (control) => (
      <FormDialog
        control={control}
        description={recording ? `${description} ${REPLACES}` : description}
        title={`Record ${title.toLowerCase()} ${mode === "again" ? "again" : "in one go"}`}
      >
        {(finish) => (
          <ConfirmForm buttonText={label} onSubmit={async () => finish(await onRecord(mode))} />
        )}
      </FormDialog>
    ),
    isDisabled: isLocked,
    label,
  });
  const again = `This starts over, with one request for each line (${String(lines.length)}).`;
  const together = draft
    ? `${TOGETHER} The new lines that are already there are not kept.`
    : TOGETHER;
  const actions = [
    ...(recording || draft ? [recordAction("Record again", "again", again)] : []),
    ...(lines.length > 1 ? [recordAction("Record in one go", "together", together)] : []),
  ];

  return (
    <li aria-label={title} className="space-y-3 p-4">
      <div className="flex min-h-8 items-center gap-3">
        <h2 className="mr-auto text-sm font-medium">{title}</h2>
        {recording && !recording.isUnclear ? (
          <ApprovalBadge approvedAt={recording.approvedAt} />
        ) : null}
        {actions.length > 0 ? <ActionMenu actions={actions} name={title} /> : null}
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
            <Button
              disabled={waitingFor !== null || recording.isUnclear}
              onClick={onApprove}
              size="sm"
              variant="outline"
            >
              Approve
            </Button>
          )}
        </div>
      ) : null}
      {recording?.isUnclear ? (
        <ProblemText problem="The lines in this recording cannot be told apart, so the video cannot use it. Record it again, from the menu." />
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
