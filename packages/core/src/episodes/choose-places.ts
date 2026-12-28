import type { Database } from "@packages/db/database";
import { chooseEpisodePlaces } from "@packages/db/episodes/query";
import type { Episode } from "@packages/db/episodes/table";
import type { PlaceId } from "@packages/db/places/place-id";
import { listEpisodePlaces } from "@packages/db/places/query";
import { addPlaceToProject } from "@packages/db/projects/query";
import { findScript } from "@packages/db/scripts/query";
import { mustFindPlace } from "../places/must-find-place";
import { mustFindStory } from "../stories/must-find-story";
import { checkWorld } from "../worlds/check-world";

const chosenIds = (db: Database, { id }: Episode): PlaceId[] =>
  listEpisodePlaces(db, id).map((place) => place.id);

/** Replaces the places of an episode. New ones are added to its project too. */
export const changePlaces = (
  db: Database,
  episode: Episode,
  placeIds: readonly PlaceId[],
): void => {
  const next = new Set(placeIds);
  const missing = findScript(db, episode.id)?.places.find(
    ({ placeId }) => placeId && !next.has(placeId),
  );
  if (missing) {
    throw new Error(
      `"${missing.name}" is in the script of this episode. Take it out of the script first`,
    );
  }
  const old = new Set(chosenIds(db, episode));
  const added = [...next].filter((id) => !old.has(id));
  const { projectId, world } = mustFindStory(db, episode.storyId);
  for (const id of added) {
    checkWorld(db, mustFindPlace(db, id), world);
  }
  for (const id of added) {
    addPlaceToProject(db, projectId, id);
  }
  chooseEpisodePlaces(db, episode.id, [...next]);
};

export const addToPlaces = (db: Database, episode: Episode, id: PlaceId): void => {
  changePlaces(db, episode, [...chosenIds(db, episode), id]);
};
