import { useRouter } from "@tanstack/react-router";
import { EmptyState } from "@/components/empty-state";
import { ChromeStatus } from "@/features/chrome-work/chrome-status";
import { useChromeWork, type ChromeWork } from "@/features/chrome-work/use-chrome-work";
import { PageHeader } from "@/layout/page-header";
import { CHARACTERS } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import { CharacterCard } from "./character-card";
import { NewCharacter } from "./new-character";

interface CharactersPageProps {
  characters: CommandOutput<"characters.list">;
  savedWork: ChromeWork;
}

/** The library of characters. */
export const CharactersPage = ({ characters, savedWork }: CharactersPageProps) => {
  const router = useRouter();
  const reload = (): Promise<void> => router.invalidate();
  const { isBusy, work } = useChromeWork(savedWork);
  const newCharacter = <NewCharacter onChanged={reload} />;
  const isEmpty = characters.length === 0;

  return (
    <>
      <PageHeader
        action={isEmpty ? null : newCharacter}
        summary={CHARACTERS.summary}
        title={CHARACTERS.title}
      />
      <div className="space-y-4">
        <ChromeStatus work={work} />
        {isEmpty ? <EmptyState action={newCharacter}>No characters yet.</EmptyState> : null}
        {characters.map((character) => (
          <CharacterCard
            character={character}
            isBusy={isBusy}
            key={character.id}
            onChanged={reload}
          />
        ))}
      </div>
    </>
  );
};
