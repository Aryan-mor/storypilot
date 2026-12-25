import { desc, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import type { CharacterId } from "../characters/character-id";
import type { Database } from "../database";
import type { PlaceId } from "../places/place-id";
import { projectIdSchema, type ProjectId } from "./project-id";
import { projectCharacters, projectPlaces, projects, type Project } from "./table";

/** Newest first. */
export const listProjects = (db: Database): Project[] =>
  db.select().from(projects).orderBy(desc(projects.createdAt), projects.id).all();

export const findProject = (db: Database, id: ProjectId): Project | undefined =>
  db.select().from(projects).where(eq(projects.id, id)).get();

export const insertProject = (db: Database, name: string): Project => {
  const project = { createdAt: new Date(), id: projectIdSchema.parse(randomUUID()), name };
  db.insert(projects).values(project).run();
  return project;
};

/** Undefined when the project does not exist. */
export const renameProject = (db: Database, id: ProjectId, name: string): Project | undefined =>
  db.update(projects).set({ name }).where(eq(projects.id, id)).returning().get();

export const deleteProject = (db: Database, id: ProjectId): void => {
  db.delete(projects).where(eq(projects.id, id)).run();
};

/** Replaces which characters the project uses. */
export const chooseProjectCharacters = (
  db: Database,
  projectId: ProjectId,
  characterIds: readonly CharacterId[],
): void => {
  db.transaction((tx) => {
    tx.delete(projectCharacters).where(eq(projectCharacters.projectId, projectId)).run();
    for (const characterId of new Set(characterIds)) {
      tx.insert(projectCharacters).values({ characterId, projectId }).run();
    }
  });
};

export const addToProject = (
  db: Database,
  projectId: ProjectId,
  characterId: CharacterId,
): void => {
  db.insert(projectCharacters).values({ characterId, projectId }).onConflictDoNothing().run();
};

/** Replaces which places the project uses. */
export const chooseProjectPlaces = (
  db: Database,
  projectId: ProjectId,
  placeIds: readonly PlaceId[],
): void => {
  db.transaction((tx) => {
    tx.delete(projectPlaces).where(eq(projectPlaces.projectId, projectId)).run();
    for (const placeId of new Set(placeIds)) {
      tx.insert(projectPlaces).values({ placeId, projectId }).run();
    }
  });
};

export const addPlaceToProject = (db: Database, projectId: ProjectId, placeId: PlaceId): void => {
  db.insert(projectPlaces).values({ placeId, projectId }).onConflictDoNothing().run();
};
