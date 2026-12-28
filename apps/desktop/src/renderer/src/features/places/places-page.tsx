import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { ProblemText } from "@/components/problem-text";
import { ChromeStatus } from "@/features/chrome-work/chrome-status";
import { useChromeWork, type ChromeWork } from "@/features/chrome-work/use-chrome-work";
import { PictureGrid } from "@/features/storyboard/picture-grid";
import { PictureTile } from "@/features/storyboard/picture-tile";
import { useWorldName } from "@/features/worlds/use-worlds";
import { useWorldFilter, WorldFilter } from "@/features/worlds/world-filter";
import { PageHeader } from "@/layout/page-header";
import { problemOf } from "@/lib/command-result";
import { PLACES } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import type { Problem } from "@packages/core/problem";
import { NewPlace } from "./new-place";
import { placeActions } from "./place-actions";

interface PlacesPageProps {
  places: CommandOutput<"places.list">;
  savedWork: ChromeWork;
}

/** The library of places. */
export const PlacesPage = ({ places, savedWork }: PlacesPageProps) => {
  const router = useRouter();
  const worldName = useWorldName();
  const reload = (): Promise<void> => router.invalidate();
  const [problem, setProblem] = useState("");
  const { isBusy, work } = useChromeWork(savedWork);
  const { filter, firstWorld, setFilter, shown } = useWorldFilter(places);
  const newPlace = <NewPlace firstWorld={firstWorld} onChanged={reload} />;
  const isEmpty = places.length === 0;

  const run = async (job: Promise<Problem | { ok: true }>): Promise<string> => {
    const nextProblem = problemOf(await job);
    await reload();
    return nextProblem;
  };

  const finish = async (job: Promise<Problem | { ok: true }>): Promise<void> => {
    setProblem(await run(job));
  };

  return (
    <>
      <PageHeader
        action={isEmpty ? null : newPlace}
        summary={PLACES.summary}
        title={PLACES.title}
      />
      <div className="space-y-4">
        <ChromeStatus work={work} />
        <ProblemText problem={problem} />
        {isEmpty ? null : <WorldFilter onChange={setFilter} value={filter} />}
        {!isEmpty && shown.length === 0 ? (
          <EmptyState action={newPlace}>No places in this world yet.</EmptyState>
        ) : null}
        {isEmpty ? (
          <EmptyState action={newPlace}>
            No places yet. The ones that a script needs are added when you approve it.
          </EmptyState>
        ) : (
          <PictureGrid>
            {shown.map((place) => (
              <PictureTile
                actions={placeActions(place, reload)}
                isBusy={isBusy}
                isDrawing={false}
                item={{ ...place, kind: "place", source: place.changedFrom, title: place.name }}
                key={place.id}
                label={worldName(place.world)}
                onApprove={(picture) => {
                  const input = { picture, placeId: place.id };
                  void finish(window.storypilot.places.approvePicture(input));
                }}
                onChoose={(bytes) =>
                  run(window.storypilot.places.choosePicture({ bytes, placeId: place.id }))
                }
                onDraw={() => {
                  void finish(window.storypilot.places.startPicture({ placeId: place.id }));
                }}
                onRemake={(note) =>
                  run(window.storypilot.places.startPicture({ note, placeId: place.id }))
                }
              />
            ))}
          </PictureGrid>
        )}
      </div>
    </>
  );
};
