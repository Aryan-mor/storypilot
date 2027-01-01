import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { addEpisodePlace, listEpisodes } from "@packages/db/episodes/query";
import type { Episode } from "@packages/db/episodes/table";
import type { PictureName } from "@packages/db/pictures/picture-name";
import { findPlaceByName, insertPlace, type PlaceText } from "@packages/db/places/query";
import type { Place } from "@packages/db/places/table";
import { addPlaceToProject } from "@packages/db/projects/query";
import {
  findScript,
  linkScriptPlace,
  listEpisodesWithProposals,
  type SavedPlace,
} from "@packages/db/scripts/query";
import { listEpisodePictures } from "@packages/db/storyboard/query";
import type { EpisodePicture } from "@packages/db/storyboard/table";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { freeName } from "../library/free-name";
import { mustFindPlace } from "../places/must-find-place";
import { mustFindStory } from "../stories/must-find-story";
import { keepReferences, keyOf, listDrawable } from "./storyboard";

/**
 * What the episode drew of this place before there was a library. The picture was saved under a hash
 * of its words, so this must not change.
 */
const findOldPicture = (
  saved: readonly EpisodePicture[],
  { description, name }: PlaceText,
  before: Place | undefined,
): { approvedAt: Date | null; drawnFrom: PictureName | null; picture: PictureName } | undefined => {
  if (before && !before.picture) {
    return undefined;
  }
  const drawnFrom = before?.picture ?? null;
  const key = keyOf(["place", name, description], drawnFrom ? [drawnFrom] : []);
  const row = saved.find((candidate) => candidate.key === key);
  return row && { approvedAt: row.approvedAt, drawnFrom, picture: row.picture };
};

/** The episode, and the later ones without a script, which would have started with its places. */
const listUsers = (db: Database, { id, number, storyId }: Episode): EpisodeId[] => [
  id,
  ...listEpisodes(db, storyId)
    .filter((later) => later.number > number && !findScript(db, later.id))
    .map((later) => later.id),
];

/**
 * Moves the new places of an approved script to the library. A new place joins the project too. A
 * changed one stays with its episodes, because what happened there belongs to their story.
 */
export const adoptPlaces = (db: Database, episodeId: EpisodeId): void => {
  const episode = mustFindEpisode(db, episodeId);
  const { projectId, world } = mustFindStory(db, episode.storyId);
  const users = listUsers(db, episode);
  const saved = listEpisodePictures(db, episodeId);
  const adopted = new Map<string, Place>();

  const adopt = ({ changedFrom, description, id, name }: SavedPlace): Place => {
    const before = changedFrom ? adopted.get(changedFrom) : undefined;
    const place = insertPlace(
      db,
      {
        changedFromId: before?.id ?? null,
        description,
        world,
        // Another story can have a place with the same name, such as "kitchen".
        name: freeName(name, (candidate) => findPlaceByName(db, candidate) !== undefined),
      },
      findOldPicture(saved, { description, name }, before),
    );
    linkScriptPlace(db, id, place.id);
    for (const user of users) {
      addEpisodePlace(db, user, place.id);
    }
    if (!before) {
      addPlaceToProject(db, projectId, place.id);
    }
    return place;
  };

  for (const place of findScript(db, episodeId)?.places ?? []) {
    adopted.set(place.name, place.placeId ? mustFindPlace(db, place.placeId) : adopt(place));
  }
  for (const { drawing, picture } of listDrawable(db, episodeId)) {
    if (picture && drawing && drawing.kind !== "place") {
      keepReferences(db, episodeId, drawing);
    }
  }
};

/** Moves the places of scripts that were approved before there was a library. */
export const adoptOldPlaces = (db: Database): void => {
  for (const episodeId of listEpisodesWithProposals(db)) {
    db.transaction(() => {
      adoptPlaces(db, episodeId);
    });
  }
};
