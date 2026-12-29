import type { WorldView } from "@/features/worlds/use-worlds";
import { matchesSearch } from "@/lib/matches-search";
import type { Kind, WorldId } from "@packages/db/worlds/worlds";

/** No kind has an empty name. */
export const ALL_KINDS = "";

interface Filtered {
  kind: Kind | null;
  name: string;
  world: WorldId;
}

export const kindNameOf = (worlds: readonly WorldView[], { kind, world }: Filtered): string =>
  worlds.find(({ id }) => id === world)?.kinds.find(({ id }) => id === kind)?.name ?? "";

/**
 * The kinds that these characters have, in the order of the worlds. Kinds of two worlds with one
 * name are one choice.
 */
export const kindNames = (
  worlds: readonly WorldView[],
  characters: readonly Filtered[],
): string[] => {
  const present = new Set(characters.map((character) => kindNameOf(worlds, character)));
  const all = worlds.flatMap(({ kinds }) => kinds.map(({ name }) => name));
  return [...new Set(all)].filter((name) => present.has(name));
};

export const filterCharacters = <Character extends Filtered>(
  worlds: readonly WorldView[],
  characters: readonly Character[],
  { kind, search }: { kind: string; search: string },
): Character[] =>
  characters.filter(
    (character) =>
      matchesSearch(character.name, search) &&
      (kind === ALL_KINDS || kindNameOf(worlds, character) === kind),
  );
