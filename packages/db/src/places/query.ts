import { and, asc, eq, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import type { Database } from "../database";
import type { EpisodeId } from "../episodes/episode-id";
import { episodePlaces } from "../episodes/table";
import type { PictureName } from "../pictures/picture-name";
import type { ProjectId } from "../projects/project-id";
import { projectPlaces } from "../projects/table";
import { DEFAULT_WORLD, type WorldId } from "../worlds/worlds";
import { placeIdSchema, type PlaceId } from "./place-id";
import { places, type Place } from "./table";

export type PlaceText = Pick<Place, "description" | "name">;
type PlacePicture = Pick<Place, "approvedAt" | "drawnFrom" | "picture">;

const NO_PICTURE: PlacePicture = { approvedAt: null, drawnFrom: null, picture: null };

// A script adds several places at once, and a changed one has to come after the place before.
const IN_ORDER = [asc(places.createdAt), asc(sql`${places}.rowid`)];

/** The whole library, in the order the places were added. */
export const listPlaces = (db: Database): Place[] =>
  db
    .select()
    .from(places)
    .orderBy(...IN_ORDER)
    .all();

export interface EpisodePlace extends Place {
  /** The picture that the shots of the episode are drawn from. Empty until the first one. */
  usedPicture: PictureName | null;
}

/** The places that an episode uses, in the order they were added to the library. */
export const listEpisodePlaces = (db: Database, episodeId: EpisodeId): EpisodePlace[] =>
  db
    .select({ place: places, usedPicture: episodePlaces.picture })
    .from(places)
    .innerJoin(episodePlaces, eq(episodePlaces.placeId, places.id))
    .where(eq(episodePlaces.episodeId, episodeId))
    .orderBy(...IN_ORDER)
    .all()
    .map(({ place, usedPicture }) => ({ ...place, usedPicture }));

/** The projects that chose the place. */
export const listProjectsOfPlace = (db: Database, id: PlaceId): ProjectId[] =>
  db
    .select()
    .from(projectPlaces)
    .where(eq(projectPlaces.placeId, id))
    .all()
    .map(({ projectId }) => projectId);

export const findPlace = (db: Database, id: PlaceId): Place | undefined =>
  db.select().from(places).where(eq(places.id, id)).get();

export const findPlaceByName = (db: Database, name: string): Place | undefined =>
  db.select().from(places).where(eq(places.name, name)).get();

/** The places that show this one after something changed there. */
export const listChangedPlaces = (db: Database, id: PlaceId): Place[] =>
  db.select().from(places).where(eq(places.changedFromId, id)).all();

export const insertPlace = (
  db: Database,
  {
    world = DEFAULT_WORLD,
    ...text
  }: PlaceText & { changedFromId: PlaceId | null; world?: WorldId },
  picture = NO_PICTURE,
): Place => {
  const place = {
    ...text,
    ...picture,
    createdAt: new Date(),
    id: placeIdSchema.parse(randomUUID()),
    world,
  };
  db.insert(places).values(place).run();
  return place;
};

export const updatePlace = (db: Database, id: PlaceId, text: PlaceText): void => {
  db.update(places).set(text).where(eq(places.id, id)).run();
};

export const deletePlace = (db: Database, id: PlaceId): void => {
  db.delete(places).where(eq(places.id, id)).run();
};

/** The places that changed from it no longer show the approved one, so they lose theirs too. */
export const withdrawPlace = (db: Database, id: PlaceId): void => {
  db.update(places).set({ approvedAt: null }).where(eq(places.id, id)).run();
  for (const changed of listChangedPlaces(db, id)) {
    withdrawPlace(db, changed.id);
  }
};

/** Replaces the picture. It and those of the places that changed from it need approval again. */
export const savePlacePicture = (
  db: Database,
  id: PlaceId,
  picture: Pick<Place, "drawnFrom" | "picture">,
): void => {
  db.update(places).set(picture).where(eq(places.id, id)).run();
  withdrawPlace(db, id);
};

/** False when the place now shows another picture than the one that was approved. */
export const approvePlace = (db: Database, id: PlaceId, picture: PictureName): boolean =>
  db
    .update(places)
    .set({ approvedAt: new Date() })
    .where(and(eq(places.id, id), eq(places.picture, picture)))
    .returning()
    .all().length > 0;
