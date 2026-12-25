import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { addEpisodePlace } from "@packages/db/episodes/query";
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
import { mustFindPlace } from "../places/must-find-place";
import { mustFindStory } from "../stories/must-find-story";
import { keepReferences, keyOf, listDrawable } from "./storyboard";

/** Another story can have a place with the same name, such as "kitchen". */
const freeName = (db: Database, name: string): string => {
  let next = name;
  for (let number = 2; findPlaceByName(db, next); number += 1) {
    next = `${name} ${number}`;
  }
  return next;
};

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

/**
 * Moves the new places of an approved script to the library. A new place joins the project too. A
 * changed one stays with its episodes, because what happened there belongs to their story.
 */
export const adoptPlaces = (db: Database, episodeId: EpisodeId): void => {
  const { projectId } = mustFindStory(db, mustFindEpisode(db, episodeId).storyId);
  const saved = listEpisodePictures(db, episodeId);
  const adopted = new Map<string, Place>();

  const adopt = ({ changedFrom, description, id, name }: SavedPlace): Place => {
    const before = changedFrom ? adopted.get(changedFrom) : undefined;
    const place = insertPlace(
      db,
      { changedFromId: before?.id ?? null, description, name: freeName(db, name) },
      findOldPicture(saved, { description, name }, before),
    );
    linkScriptPlace(db, id, place.id);
    addEpisodePlace(db, episodeId, place.id);
    if (!before) {
      addPlaceToProject(db, projectId, place.id);
    }
    return place;
  };

  for (const place of findScript(db, episodeId)?.places ?? []) {
    adopted.set(place.name, place.placeId ? mustFindPlace(db, place.placeId) : adopt(place));
  }
  for (const { drawing, picture } of listDrawable(db, episodeId)) {
    if (picture && drawing?.kind === "shot") {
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
