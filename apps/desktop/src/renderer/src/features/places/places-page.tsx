import { useRouter } from "@tanstack/react-router";
import { MapPin } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Gallery } from "@/components/gallery";
import { SearchField } from "@/components/search-field";
import { Toolbar } from "@/components/toolbar";
import { ChromeStatus } from "@/features/chrome-work/chrome-status";
import { useChromeWork, type ChromeWork } from "@/features/chrome-work/use-chrome-work";
import { useWorldName } from "@/features/worlds/use-worlds";
import { useWorldFilter, WorldFilter } from "@/features/worlds/world-filter";
import { PageHeader } from "@/layout/page-header";
import { countText } from "@/lib/count-text";
import { matchesSearch } from "@/lib/matches-search";
import { useKeptState } from "@/lib/use-kept-state";
import { PLACES } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import { NewPlace } from "./new-place";
import { PlaceTile } from "./place-tile";

interface PlacesPageProps {
  places: CommandOutput<"places.list">;
  savedWork: ChromeWork;
}

/** The library of places. */
export const PlacesPage = ({ places, savedWork }: PlacesPageProps) => {
  const router = useRouter();
  const worldName = useWorldName();
  const reload = (): Promise<void> => router.invalidate();
  const { work } = useChromeWork(savedWork);
  const { filter, firstWorld, setFilter, shown } = useWorldFilter("places", places);
  const [search, setSearch] = useKeptState("places.search", "");
  const found = shown.filter(({ name }) => matchesSearch(name, search));
  const newPlace = <NewPlace firstWorld={firstWorld} onChanged={reload} />;
  const isEmpty = places.length === 0;

  return (
    <>
      <PageHeader
        action={isEmpty ? null : newPlace}
        summary={PLACES.summary}
        title={PLACES.title}
      />
      <div className="space-y-5">
        <ChromeStatus work={work} />
        {isEmpty ? (
          <EmptyState action={newPlace} icon={MapPin}>
            No places yet. The ones that a script needs are added when you approve it.
          </EmptyState>
        ) : (
          <>
            <Toolbar count={countText(found.length, "place")}>
              <SearchField label="Search by name" onChange={setSearch} value={search} />
              <WorldFilter onChange={setFilter} value={filter} />
            </Toolbar>
            {found.length === 0 ? (
              <EmptyState action={newPlace} icon={MapPin}>
                {shown.length === 0
                  ? "No places in this world yet."
                  : "No place matches. Change the search or the world."}
              </EmptyState>
            ) : null}
            <Gallery>
              {found.map((place) => (
                <PlaceTile key={place.id} place={place} worldName={worldName(place.world)} />
              ))}
            </Gallery>
          </>
        )}
      </div>
    </>
  );
};
