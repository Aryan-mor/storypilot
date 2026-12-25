import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { listEpisodePlaces } from "@packages/db/places/query";
import type { Place } from "@packages/db/places/table";
import type { ScriptContent } from "@packages/db/scripts/query";
import { MAX_PLACES } from "./script-limits";

/** The places of the episode under short keys, because Gemini does not copy a name exactly every time. */
export type KnownPlaces = ReadonlyMap<
  string,
  Pick<Place, "changedFromId" | "description" | "id" | "name">
>;

export const readKnownPlaces = (db: Database, episodeId: EpisodeId): KnownPlaces =>
  new Map(listEpisodePlaces(db, episodeId).map((place, index) => [`p${index + 1}`, place]));

/** The key of a known place, or the name of a new one. */
export const placeKeyOf = (known: KnownPlaces, name: string): string =>
  [...known].find(([, place]) => place.name === name)?.[0] ?? name;

const findProblem = ({ places, scenes }: ScriptContent): string | undefined => {
  const earlier = new Set<string>();
  for (const { changedFrom, description, name } of places) {
    if (earlier.has(name)) {
      return `Two places have the name "${name}"`;
    }
    if (description === "") {
      return `The new place "${name}" has no description`;
    }
    if (changedFrom && !earlier.has(changedFrom)) {
      return `"${changedFrom}" is not an earlier place`;
    }
    earlier.add(name);
  }
  const unknown = scenes.find(({ place }) => !earlier.has(place));
  if (unknown) {
    return `"${unknown.place}" is not one of the places`;
  }
  return places.length > MAX_PLACES ? `A script has at most ${MAX_PLACES} places` : undefined;
};

/**
 * Puts the places of the library that a script uses before its new ones. The script can call them by
 * key or by name.
 */
export const resolvePlaces = (known: KnownPlaces, script: ScriptContent): ScriptContent => {
  const byName = new Map([...known.values()].map((place) => [place.name, place]));
  const find = (ref: string) => known.get(ref) ?? byName.get(ref);
  const nameOf = (ref: string): string => find(ref)?.name ?? ref;

  const proposals = script.places
    .filter(({ name }) => !find(name))
    .map((place) => ({ ...place, changedFrom: place.changedFrom && nameOf(place.changedFrom) }));
  const scenes = script.scenes.map((scene) => ({ ...scene, place: nameOf(scene.place) }));
  const used = new Set([
    ...scenes.map(({ place }) => place),
    ...proposals.map(({ changedFrom }) => changedFrom),
  ]);
  const existing = [...known.values()]
    .filter(({ name }) => used.has(name))
    .map(({ description, id, name }) => ({ description, name, placeId: id }));

  const resolved = { ...script, places: [...existing, ...proposals], scenes };
  const problem = findProblem(resolved);
  if (problem) {
    throw new Error(`The script cannot be used. ${problem}`);
  }
  return resolved;
};
