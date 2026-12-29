import { asc, eq, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import type { Database } from "../database";
import type { PictureName } from "../pictures/picture-name";
import { addedKinds, ownKinds, ownWorlds, type OwnKind, type OwnWorld } from "./table";
import { ownKindIdSchema, ownWorldIdSchema, type OwnKindId, type OwnWorldId } from "./world-id";
import { isBuiltInWorld, type WorldId } from "./worlds";

export type WorldText = Pick<OwnWorld, "background" | "face" | "medium" | "name" | "style">;
export type KindText = Pick<OwnKind, "body" | "clothes" | "firstDescription" | "name" | "subject">;

// A copy makes several at once, so the row number breaks a tie.
const IN_ADDED_ORDER = sql`rowid`;

/** In the order they were made. */
export const listOwnWorlds = (db: Database): OwnWorld[] =>
  db.select().from(ownWorlds).orderBy(asc(ownWorlds.createdAt), IN_ADDED_ORDER).all();

export const findOwnWorld = (db: Database, id: OwnWorldId): OwnWorld | undefined =>
  db.select().from(ownWorlds).where(eq(ownWorlds.id, id)).get();

export const insertOwnWorld = (db: Database, text: WorldText): OwnWorld => {
  const world = { ...text, createdAt: new Date(), id: ownWorldIdSchema.parse(randomUUID()) };
  db.insert(ownWorlds).values(world).run();
  return world;
};

export const updateOwnWorld = (db: Database, id: OwnWorldId, text: WorldText): void => {
  db.update(ownWorlds).set(text).where(eq(ownWorlds.id, id)).run();
};

/** Its kinds are deleted too. */
export const deleteOwnWorld = (db: Database, id: OwnWorldId): void => {
  db.delete(ownWorlds).where(eq(ownWorlds.id, id)).run();
};

/** The kinds that the user made for one world, in the order they were added. */
export const listKinds = (db: Database, worldId: WorldId): OwnKind[] => {
  if (isBuiltInWorld(worldId)) {
    return db
      .select()
      .from(addedKinds)
      .where(eq(addedKinds.worldId, worldId))
      .orderBy(asc(addedKinds.createdAt), IN_ADDED_ORDER)
      .all();
  }
  return db
    .select()
    .from(ownKinds)
    .where(eq(ownKinds.worldId, worldId))
    .orderBy(asc(ownKinds.createdAt), IN_ADDED_ORDER)
    .all();
};

export const findKind = (db: Database, id: OwnKindId): OwnKind | undefined =>
  db.select().from(ownKinds).where(eq(ownKinds.id, id)).get() ??
  db.select().from(addedKinds).where(eq(addedKinds.id, id)).get();

export const insertKind = (
  db: Database,
  worldId: WorldId,
  text: KindText,
  picture: PictureName | null = null,
): OwnKind => {
  const kind = {
    ...text,
    createdAt: new Date(),
    id: ownKindIdSchema.parse(randomUUID()),
    picture,
  };
  if (isBuiltInWorld(worldId)) {
    db.insert(addedKinds)
      .values({ ...kind, worldId })
      .run();
  } else {
    db.insert(ownKinds)
      .values({ ...kind, worldId })
      .run();
  }
  return { ...kind, worldId };
};

// An id is in one of the two tables, so the other one is not touched.
export const updateKind = (db: Database, id: OwnKindId, text: KindText): void => {
  db.update(ownKinds).set(text).where(eq(ownKinds.id, id)).run();
  db.update(addedKinds).set(text).where(eq(addedKinds.id, id)).run();
};

export const setKindPicture = (db: Database, id: OwnKindId, picture: PictureName): void => {
  db.update(ownKinds).set({ picture }).where(eq(ownKinds.id, id)).run();
  db.update(addedKinds).set({ picture }).where(eq(addedKinds.id, id)).run();
};

/** The database refuses one that a character has. */
export const deleteKind = (db: Database, id: OwnKindId): void => {
  db.delete(ownKinds).where(eq(ownKinds.id, id)).run();
  db.delete(addedKinds).where(eq(addedKinds.id, id)).run();
};
