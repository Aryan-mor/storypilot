import type { ReactNode } from "react";
import { ChooseForm } from "@/components/choose-form";
import { FormDialogButton } from "@/components/form-dialog-button";
import { NewPlace } from "@/features/places/new-place";
import { problemOf } from "@/lib/command-result";
import { PROJECTS } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import type { WorldId } from "@packages/db/worlds/worlds";

interface PlacesPanelProps {
  /** The pictures of the places in the script. */
  children: ReactNode;
  chosen: CommandOutput<"places.list">;
  episodeId: string;
  library: CommandOutput<"places.list">;
  onChanged: () => Promise<void>;
  projectId: string;
  /** The world of the story. */
  world: WorldId;
}

/** The places of one episode, chosen from those of its project and world. */
export const PlacesPanel = ({
  children,
  chosen,
  episodeId,
  library,
  onChanged,
  projectId,
  world,
}: PlacesPanelProps) => {
  const chosenIds = chosen.map(({ id }) => id);
  const options = library.filter(
    (place) =>
      chosenIds.includes(place.id) ||
      (place.world === world && place.projectIds.some((candidate) => candidate === projectId)),
  );

  const choose = async (placeIds: string[]): Promise<string> => {
    const result = await window.storypilot.run("episodes.choosePlaces", {
      id: episodeId,
      placeIds,
    });
    await onChanged();
    return problemOf(result);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="max-w-xl flex-1 basis-80 space-y-1 text-sm text-pretty text-muted-foreground">
          <p>
            The script can use the chosen places and add new ones. A new one joins the library when
            you approve the script.
          </p>
          {chosen.length > 0 ? (
            <p>
              Chosen:{" "}
              <bdi className="text-foreground">{chosen.map(({ name }) => name).join(", ")}</bdi>
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 gap-2">
          <FormDialogButton
            buttonText="Choose places"
            description="These are the places of the project in the world of this story. Choose more for the project on the Projects page."
            title="Choose places"
            variant="outline"
          >
            {(finish) => (
              <ChooseForm
                chosenIds={chosenIds}
                emptyText="The project has no places of this world yet. Choose some on the Projects page, or add a new one here."
                items={options}
                onSubmit={async (ids) => finish(await choose(ids))}
                source={PROJECTS}
              />
            )}
          </FormDialogButton>
          <NewPlace episodeId={episodeId} onChanged={onChanged} storyWorld={world} />
        </div>
      </div>
      {children}
    </div>
  );
};
