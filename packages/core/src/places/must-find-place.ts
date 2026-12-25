import type { Database } from "@packages/db/database";
import type { PlaceId } from "@packages/db/places/place-id";
import { findPlace } from "@packages/db/places/query";
import type { Place } from "@packages/db/places/table";
import { PLACE_GONE } from "../problem";

export const mustFindPlace = (db: Database, id: PlaceId): Place => {
  const place = findPlace(db, id);
  if (!place) {
    throw new Error(PLACE_GONE);
  }
  return place;
};
