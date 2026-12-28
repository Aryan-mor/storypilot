import type { CharacterId } from "@packages/db/characters/character-id";
import { listCast } from "@packages/db/characters/query";
import type { Database } from "@packages/db/database";
import { chooseCast } from "@packages/db/episodes/query";
import type { Episode } from "@packages/db/episodes/table";
import { addToProject } from "@packages/db/projects/query";
import { findScript } from "@packages/db/scripts/query";
import { mustFindCharacter } from "../characters/must-find-character";
import { peopleOf } from "../scripts/cast";
import { mustFindStory } from "../stories/must-find-story";
import { checkWorld } from "../worlds/check-world";

const castIds = (db: Database, { id }: Episode): CharacterId[] =>
  listCast(db, id).map((character) => character.id);

/** Replaces the characters of an episode. New ones are added to its project too. */
export const changeCast = (
  db: Database,
  episode: Episode,
  characterIds: readonly CharacterId[],
): void => {
  const next = new Set(characterIds);
  const script = findScript(db, episode.id);
  const missing = script && [...peopleOf(script)].find((id) => !next.has(id));
  if (missing) {
    const { name } = mustFindCharacter(db, missing);
    throw new Error(`${name} is in the script of this episode. Take them out of the script first`);
  }
  const old = new Set(castIds(db, episode));
  const added = [...next].filter((id) => !old.has(id));
  const { projectId, world } = mustFindStory(db, episode.storyId);
  for (const id of added) {
    checkWorld(db, mustFindCharacter(db, id), world);
  }
  for (const id of added) {
    addToProject(db, projectId, id);
  }
  chooseCast(db, episode.id, [...next]);
};

export const addToCast = (db: Database, episode: Episode, id: CharacterId): void => {
  changeCast(db, episode, [...castIds(db, episode), id]);
};
