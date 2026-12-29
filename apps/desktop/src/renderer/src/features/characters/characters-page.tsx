import { useRouter } from "@tanstack/react-router";
import { UserRound } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Gallery } from "@/components/gallery";
import { SearchField } from "@/components/search-field";
import { Toolbar } from "@/components/toolbar";
import { ChromeStatus } from "@/features/chrome-work/chrome-status";
import { useChromeWork, type ChromeWork } from "@/features/chrome-work/use-chrome-work";
import { useWorlds } from "@/features/worlds/use-worlds";
import { useWorldFilter, WorldFilter } from "@/features/worlds/world-filter";
import { PageHeader } from "@/layout/page-header";
import { countText } from "@/lib/count-text";
import { useKeptState } from "@/lib/use-kept-state";
import { CHARACTERS } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import { ALL_KINDS, filterCharacters, kindNames } from "./character-filters";
import { CharacterTile } from "./character-tile";
import { KindFilter } from "./kind-filter";
import { NewCharacter } from "./new-character";

interface CharactersPageProps {
  characters: CommandOutput<"characters.list">;
  savedWork: ChromeWork;
}

/** The library of characters. */
export const CharactersPage = ({ characters, savedWork }: CharactersPageProps) => {
  const router = useRouter();
  const reload = (): Promise<void> => router.invalidate();
  const { work } = useChromeWork(savedWork);
  const worlds = useWorlds();
  const { filter, firstWorld, setFilter, shown } = useWorldFilter("characters", characters);
  const [search, setSearch] = useKeptState("characters.search", "");
  const [chosenKind, setKind] = useKeptState("characters.kind", ALL_KINDS);
  const names = kindNames(worlds, shown);
  // The world filter can take away every character of the chosen kind.
  const kind = names.includes(chosenKind) ? chosenKind : ALL_KINDS;
  const found = filterCharacters(worlds, shown, { kind, search });
  const newCharacter = <NewCharacter firstWorld={firstWorld} onChanged={reload} />;
  const isEmpty = characters.length === 0;

  return (
    <>
      <PageHeader
        action={isEmpty ? null : newCharacter}
        summary={CHARACTERS.summary}
        title={CHARACTERS.title}
      />
      <div className="space-y-5">
        <ChromeStatus work={work} />
        {isEmpty ? (
          <EmptyState action={newCharacter} icon={UserRound}>
            No characters yet.
          </EmptyState>
        ) : (
          <>
            <Toolbar count={countText(found.length, "character")}>
              <SearchField label="Search by name" onChange={setSearch} value={search} />
              <WorldFilter onChange={setFilter} value={filter} />
              <KindFilter names={names} onChange={setKind} value={kind} />
            </Toolbar>
            {found.length === 0 ? (
              <EmptyState action={newCharacter} icon={UserRound}>
                {shown.length === 0
                  ? "No characters in this world yet."
                  : "No character matches. Change the search or the filters."}
              </EmptyState>
            ) : null}
            <Gallery>
              {found.map((character) => (
                <CharacterTile character={character} key={character.id} />
              ))}
            </Gallery>
          </>
        )}
      </div>
    </>
  );
};
