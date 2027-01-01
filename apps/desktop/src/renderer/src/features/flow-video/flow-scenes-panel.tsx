import { useState } from "react";
import { JobRunning } from "@/components/job-progress";
import { ProblemText } from "@/components/problem-text";
import { Button } from "@packages/ui/components/button";
import type {
  FlowVideoState,
  MakeFlowVideosInput,
  SaveFlowScenesInput,
} from "../../../../shared/flow-video";
import { AddSceneForm, type ShotName } from "./add-scene-form";
import { SceneCard } from "./scene-card";
import { SpendButton } from "./spend-button";
import { useFlowVideos } from "./use-flow-videos";

interface FlowScenesPanelProps {
  episodeId: string;
  onChanged: () => Promise<void>;
  /** The shots of the script, in order. */
  shots: readonly ShotName[];
}

type Scenes = FlowVideoState["scenes"];
type Change = SaveFlowScenesInput["scenes"][number];

const coversOf = (ids: readonly string[], shots: readonly ShotName[]): string => {
  const titles = ids.map((id) => shots.find((shot) => shot.id === id)?.title ?? "a removed shot");
  const [first = ""] = titles;
  return titles.length > 1 ? `${first} to ${titles.at(-1) ?? ""}` : first;
};

export const FlowScenesPanel = ({ episodeId, onChanged, shots }: FlowScenesPanelProps) => {
  const state = useFlowVideos(episodeId, onChanged);
  const [problem, setProblem] = useState("");
  if (!state || shots.length === 0) {
    return null;
  }
  const { queue, scenes } = state;
  const kept = (all: Scenes): Change[] => all.map(({ id }) => ({ id }));

  const save = async (next: Change[]): Promise<string> => {
    const result = await window.storypilot.flowVideos.save({ episodeId, scenes: next });
    return result.ok ? "" : result.problem;
  };
  const make = async (
    request: Pick<MakeFlowVideosInput, "remake" | "sceneIds">,
  ): Promise<string> => {
    const result = await window.storypilot.flowVideos.make({
      ...request,
      allowCredits: true,
      episodeId,
    });
    if (!result.ok) {
      return result.problem;
    }
    const [skipped] = result.queued.length === 0 ? result.skipped : [];
    return skipped ? `Scene ${String(skipped.number)}: ${skipped.reason}` : "";
  };
  const goOn = async (): Promise<void> => {
    // What waits is not queued twice; asking for it only starts the queue again.
    const sceneIds = scenes.filter(({ status }) => status === "queued").map(({ id }) => id);
    await make({ sceneIds });
  };
  const stop = async (): Promise<void> => {
    const { stillMaking } = await window.storypilot.flowVideos.stop();
    setProblem(
      stillMaking
        ? "Flow already got one video. It cannot be taken back and is still collected."
        : "",
    );
  };

  return (
    <section aria-label="Video clips from Google Flow" className="space-y-4">
      <div className="space-y-1">
        <h2 className="font-medium">Video clips from Google Flow</h2>
        <p className="text-sm text-pretty text-muted-foreground">
          Each scene is one clip of 8 seconds with its own sound, made through tabgate. The video of
          the episode uses the clips in place of the shots that they cover.
        </p>
      </div>
      {queue.state === "running" ? (
        <JobRunning
          onStop={() => {
            void stop();
          }}
          text={queue.problem ?? "Making the clips one after another"}
        />
      ) : null}
      {queue.state === "paused" ? (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted p-4">
          <div className="mr-auto">
            <ProblemText problem={queue.problem ?? "The queue is waiting."} />
          </div>
          <Button
            onClick={() => {
              void goOn();
            }}
            size="sm"
          >
            Go on
          </Button>
          <Button
            onClick={() => {
              void stop();
            }}
            size="sm"
            variant="outline"
          >
            Stop
          </Button>
        </div>
      ) : null}
      <ProblemText problem={problem} />
      <ul className="space-y-4">
        {scenes.map((scene) => (
          <SceneCard
            covers={coversOf(scene.shotIds, shots)}
            episodeId={episodeId}
            key={[scene.id, scene.prompt, scene.trimStartSeconds, scene.trimEndSeconds].join()}
            onMake={(remake) => make({ remake, sceneIds: [scene.id] })}
            onRemove={() => save(kept(scenes.filter(({ id }) => id !== scene.id)))}
            onSave={(change) =>
              save(kept(scenes).map((row) => (row.id === scene.id ? { ...row, ...change } : row)))
            }
            scene={scene}
          />
        ))}
      </ul>
      {scenes.length > 0 ? (
        <SpendButton
          buttonText="Make all missing videos"
          isDisabled={queue.state === "running"}
          onConfirm={() => make({})}
          title="Make the missing clips in Flow?"
          variant="default"
        />
      ) : null}
      <AddSceneForm onAdd={(scene) => save([...kept(scenes), scene])} shots={shots} />
    </section>
  );
};
