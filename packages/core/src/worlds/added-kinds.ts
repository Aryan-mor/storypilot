import type { Database } from "@packages/db/database";
import { listKinds } from "@packages/db/worlds/query";
import type { OwnKind } from "@packages/db/worlds/table";
import type { BuiltInWorld } from "@packages/db/worlds/worlds";
import { MAX_KIND_NAME_LENGTH } from "./world-limits";
import { kindsOf, kindWords, WORLDS } from "./worlds";

export const shippedKindNames = (id: BuiltInWorld): { name: string }[] =>
  kindsOf(WORLDS[id]).map((kind) => ({ name: kindWords(WORLDS[id], kind).name }));

const freeName = (name: string, taken: ReadonlySet<string>): string => {
  for (let number = 1; ; number += 1) {
    const suffix = number === 1 ? " (yours)" : ` (yours ${number})`;
    const next = `${name.slice(0, MAX_KIND_NAME_LENGTH - suffix.length).trimEnd()}${suffix}`;
    if (!taken.has(next.toLowerCase())) {
      return next;
    }
  }
};

/**
 * The kinds that the user added to a world of the app. An update can ship a kind with the name of
 * one of them, which is then shown under another name.
 */
export const listAddedKinds = (db: Database, id: BuiltInWorld): OwnKind[] => {
  const added = listKinds(db, id);
  const shipped = new Set(shippedKindNames(id).map(({ name }) => name.toLowerCase()));
  const taken = new Set([...shipped, ...added.map(({ name }) => name.toLowerCase())]);
  return added.map((kind) => {
    if (!shipped.has(kind.name.toLowerCase())) {
      return kind;
    }
    const name = freeName(kind.name, taken);
    taken.add(name.toLowerCase());
    return { ...kind, name };
  });
};
