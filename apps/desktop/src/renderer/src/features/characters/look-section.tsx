import { Plus, Shirt } from "lucide-react";
import { ActionButton } from "@/components/action-button";
import type { MenuAction } from "@/components/action-menu";
import { EmptyState } from "@/components/empty-state";
import { SearchField } from "@/components/search-field";
import { matchesSearch } from "@/lib/matches-search";
import { useKeptState } from "@/lib/use-kept-state";
import type { Character } from "./character-actions";
import { LookPanel } from "./look-panel";

interface LookSectionProps {
  addLook: MenuAction;
  character: Character;
  isBusy: boolean;
  onChanged: () => Promise<void>;
}

/** The other outfits of a character, which can be searched by name. */
export const LookSection = ({ addLook, character, isBusy, onChanged }: LookSectionProps) => {
  const { id, looks } = character;
  const [search, setSearch] = useKeptState(`looks.search.${id}`, "");
  const found = looks.filter((look) => matchesSearch(look.name, search));
  const addButton = <ActionButton action={addLook} icon={Plus} />;

  return (
    <section aria-labelledby="looks-heading" className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold" id="looks-heading">
          Looks
        </h2>
        <span className="text-sm text-muted-foreground tabular-nums">{looks.length}</span>
        {looks.length === 0 ? null : (
          <div className="ms-auto flex flex-wrap items-center gap-2">
            <SearchField label="Search looks by name" onChange={setSearch} value={search} />
            {addButton}
          </div>
        )}
      </div>
      {looks.length === 0 ? (
        <EmptyState action={addButton} icon={Shirt}>
          No looks yet. A look is another outfit or condition of the same person.
        </EmptyState>
      ) : null}
      {looks.length > 0 && found.length === 0 ? (
        <p className="text-sm text-muted-foreground">No look has that name.</p>
      ) : null}
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] gap-4">
        {found.map((look) => (
          <li className="rounded-xl border bg-card p-3 shadow-panel" key={look.id}>
            <LookPanel character={character} isBusy={isBusy} look={look} onChanged={onChanged} />
          </li>
        ))}
      </ul>
    </section>
  );
};
