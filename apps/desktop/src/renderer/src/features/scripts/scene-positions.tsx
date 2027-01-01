import { FormDialogButton } from "@/components/form-dialog-button";
import { problemOf } from "@/lib/command-result";
import type { CommandOutput } from "@packages/core/commands";
import { SIDE_TITLES } from "./position-row-fields";
import { PositionsForm } from "./positions-form";

type Scene = NonNullable<CommandOutput<"scripts.get">["script"]>["scenes"][number];

interface ScenePositionsProps {
  /** Those of the episode. */
  characters: readonly { id: string; name: string }[];
  isBusy: boolean;
  nameOf: (characterId: string) => string;
  /** The number of the scene. */
  number: number;
  onChanged: () => Promise<void>;
  positions: Scene["positions"];
  sceneId: Scene["id"];
}

/** Who is where in a scene, and the dialog that changes it. */
export const ScenePositions = ({
  characters,
  isBusy,
  nameOf,
  number,
  onChanged,
  positions,
  sceneId,
}: ScenePositionsProps) => (
  <div className="space-y-1">
    {positions.length > 0 ? (
      <ol aria-label={`Positions in scene ${String(number)}, left to right`} className="text-sm">
        {positions.map(({ characterId, side, spot }) => (
          <li className="text-pretty text-muted-foreground" key={characterId}>
            <bdi className="font-medium text-foreground">{nameOf(characterId)}</bdi> (
            {SIDE_TITLES[side].toLowerCase()}): <bdi dir="auto">{spot}</bdi>
          </li>
        ))}
      </ol>
    ) : null}
    <FormDialogButton
      buttonText="Positions"
      description="List who is there, from the viewer's left to right. With two or more people the scene gets a main picture, which you approve before its shots are drawn. Shots that already have a picture keep it until you make them again."
      isDisabled={isBusy}
      title={`Positions in scene ${String(number)}`}
      variant="outline"
    >
      {(finish) => (
        <PositionsForm
          characters={characters}
          isBusy={isBusy}
          onSubmit={async (next) => {
            const result = await window.storypilot.run("scripts.setScenePositions", {
              positions: next,
              sceneId,
            });
            await onChanged();
            return finish(problemOf(result));
          }}
          positions={positions}
        />
      )}
    </FormDialogButton>
  </div>
);
