import { listCharacters, withdrawIdentity } from "@packages/db/characters/query";
import type { Database } from "@packages/db/database";
import { listPlaces, withdrawPlace } from "@packages/db/places/query";
import type { Kind, WorldId } from "@packages/db/worlds/worlds";

/** After new words for a kind: the sheets of its characters have to be approved again. */
export const withdrawKind = (db: Database, kind: Kind): void => {
  for (const character of listCharacters(db)) {
    if (character.kind === kind) {
      withdrawIdentity(db, character.id);
    }
  }
};

/** After a new style: everything drawn in the world has to be approved again. */
export const withdrawWorld = (db: Database, world: WorldId): void => {
  for (const character of listCharacters(db)) {
    if (character.world === world) {
      withdrawIdentity(db, character.id);
    }
  }
  for (const place of listPlaces(db)) {
    if (place.world === world) {
      withdrawPlace(db, place.id);
    }
  }
};
