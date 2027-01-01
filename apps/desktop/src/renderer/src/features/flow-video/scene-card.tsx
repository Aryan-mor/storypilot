import { useState } from "react";
import { Field } from "@/components/field";
import { ProblemText } from "@/components/problem-text";
import { SavedPicture } from "@/components/saved-picture";
import { problemOf } from "@/lib/command-result";
import { Badge } from "@packages/ui/components/badge";
import { Button } from "@packages/ui/components/button";
import { Input } from "@packages/ui/components/input";
import { Textarea } from "@packages/ui/components/textarea";
import type { FlowVideoResult, FlowVideoState } from "../../../../shared/flow-video";
import { SpendButton } from "./spend-button";

type Scene = FlowVideoState["scenes"][number];

const STATUS: Record<Scene["status"], string> = {
  done: "Video ready",
  failed: "Failed",
  making: "Flow is making it",
  none: "No video",
  queued: "Waiting",
  starting: "Starting in Flow",
};

const isBusyScene = ({ status }: Scene): boolean =>
  status === "making" || status === "queued" || status === "starting";

interface SceneCardProps {
  episodeId: string;
  onMake: (remake: boolean) => Promise<string>;
  onRemove: () => Promise<string>;
  /** Saves what changed of this scene. */
  onSave: (change: {
    prompt: string;
    trimEndSeconds: number | null;
    trimStartSeconds: number;
  }) => Promise<string>;
  /** Such as "Shot 1 to Shot 3". */
  covers: string;
  scene: Scene;
}

export const SceneCard = ({
  covers,
  episodeId,
  onMake,
  onRemove,
  onSave,
  scene,
}: SceneCardProps) => {
  const [prompt, setPrompt] = useState(scene.prompt);
  const [start, setStart] = useState(String(scene.trimStartSeconds));
  const [end, setEnd] = useState(scene.trimEndSeconds === null ? "" : String(scene.trimEndSeconds));
  const [problem, setProblem] = useState("");
  const ref = { episodeId, sceneId: scene.id };
  const isBusy = isBusyScene(scene);
  const hasClip = scene.clipId !== null;
  const isChanged =
    prompt !== scene.prompt ||
    Number(start) !== scene.trimStartSeconds ||
    (end === "" ? null : Number(end)) !== scene.trimEndSeconds;

  const run = async (work: Promise<FlowVideoResult>): Promise<void> => {
    const result = await work;
    setProblem(result.ok ? "" : result.problem);
  };
  const save = async (): Promise<void> => {
    setProblem(
      await onSave({
        prompt,
        trimEndSeconds: end === "" ? null : Number(end),
        trimStartSeconds: Number(start),
      }),
    );
  };

  return (
    <li className="space-y-3 rounded-lg border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-medium">Scene {scene.number}</h3>
        <span className="text-sm text-muted-foreground">{covers}</span>
        <Badge variant={scene.status === "failed" ? "destructive" : "secondary"}>
          {STATUS[scene.status]}
        </Badge>
        {scene.source === "attached" ? <Badge variant="outline">Your file</Badge> : null}
      </div>
      <ProblemText problem={scene.problem ?? ""} />
      <ProblemText problem={scene.coverageProblem ?? ""} />
      {scene.isStale ? (
        <p className="text-sm">The video was made from another prompt or other frames.</p>
      ) : null}
      <div className="flex flex-wrap gap-4">
        {(["start", "end"] as const).map((frame) => {
          const name = frame === "start" ? scene.startFrame : scene.endFrame;
          const label = frame === "start" ? "Start frame" : "End frame";
          return (
            <figure className="w-28 space-y-1" key={frame}>
              <figcaption className="text-sm">{label}</figcaption>
              {name ? (
                <SavedPicture
                  alt={label}
                  className="aspect-[9/16] w-full rounded"
                  key={name}
                  name={name}
                />
              ) : (
                <p className="text-xs text-muted-foreground">None</p>
              )}
              <Button
                onClick={() => {
                  void run(window.storypilot.flowVideos.chooseFrame({ ...ref, frame }));
                }}
                size="sm"
                variant="outline"
              >
                Choose
              </Button>
              {frame === "end" && name ? (
                <Button
                  onClick={() => {
                    void run(
                      window.storypilot.flowVideos.chooseFrame({ ...ref, frame, remove: true }),
                    );
                  }}
                  size="sm"
                  variant="ghost"
                >
                  Remove
                </Button>
              ) : null}
            </figure>
          );
        })}
        <div className="min-w-64 flex-1 space-y-3">
          <Field label="Prompt for Flow">
            {({ id }) => (
              <Textarea
                id={id}
                onChange={({ target }) => {
                  setPrompt(target.value);
                }}
                value={prompt}
              />
            )}
          </Field>
          <div className="flex gap-3">
            <Field label="Trim from (seconds)">
              {({ id }) => (
                <Input
                  id={id}
                  min={0}
                  onChange={({ target }) => {
                    setStart(target.value);
                  }}
                  step={0.1}
                  type="number"
                  value={start}
                />
              )}
            </Field>
            <Field label="Trim to (empty: the end)">
              {({ id }) => (
                <Input
                  id={id}
                  min={0.5}
                  onChange={({ target }) => {
                    setEnd(target.value);
                  }}
                  step={0.1}
                  type="number"
                  value={end}
                />
              )}
            </Field>
          </div>
        </div>
      </div>
      <ProblemText problem={problem} />
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={!isChanged}
          onClick={() => {
            void save();
          }}
          size="sm"
        >
          Save
        </Button>
        <SpendButton
          buttonText={hasClip || scene.maybeSent ? "Make again" : "Make video"}
          isDisabled={isBusy || isChanged}
          onConfirm={() => onMake(hasClip || scene.maybeSent)}
          title={`Make scene ${String(scene.number)} in Flow?`}
        />
        <Button
          disabled={isBusy}
          onClick={() => {
            void run(window.storypilot.flowVideos.attach(ref));
          }}
          size="sm"
          variant="outline"
        >
          Attach my mp4
        </Button>
        {hasClip ? (
          <Button
            onClick={() => {
              void window.storypilot.flowVideos.show(ref).then((result) => {
                setProblem(problemOf(result));
              });
            }}
            size="sm"
            variant="outline"
          >
            Show in folder
          </Button>
        ) : null}
        <Button
          disabled={isBusy}
          onClick={() => {
            void onRemove().then(setProblem);
          }}
          size="sm"
          variant="ghost"
        >
          Remove scene
        </Button>
      </div>
    </li>
  );
};
