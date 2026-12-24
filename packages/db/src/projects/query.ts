import { desc, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import type { Database } from "../database";
import { projectIdSchema, type ProjectId } from "./project-id";
import { projects, type Project } from "./table";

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
