import { z } from "zod";
import { projectIdSchema } from "@packages/db/projects/project-id";
import {
  deleteProject,
  insertProject,
  listProjects,
  renameProject,
} from "@packages/db/projects/query";
import { defineCommand } from "../define-command";
import { MAX_PROJECT_NAME_LENGTH } from "./project-limits";

const nameSchema = z
  .string()
  .trim()
  .min(1, "Give the project a name")
  .max(MAX_PROJECT_NAME_LENGTH, `Use at most ${MAX_PROJECT_NAME_LENGTH} characters`);

export const PROJECT_COMMANDS = {
  "projects.create": defineCommand({
    description: "Create a project. A project holds stories.",
    effect: "write",
    input: z.object({ name: nameSchema }),
    run: ({ db }, { name }) => insertProject(db, name),
  }),
  "projects.delete": defineCommand({
    description: "Delete a project for good. This cannot be undone.",
    effect: "delete",
    input: z.object({ id: projectIdSchema }),
    run: ({ db }, { id }) => {
      deleteProject(db, id);
    },
  }),
  "projects.list": defineCommand({
    description: "List all projects, newest first.",
    effect: "read",
    input: z.object({}),
    run: ({ db }) => listProjects(db),
  }),
  "projects.rename": defineCommand({
    description: "Rename a project.",
    effect: "write",
    input: z.object({ id: projectIdSchema, name: nameSchema }),
    run: ({ db }, { id, name }) => {
      const project = renameProject(db, id, name);
      if (!project) {
        throw new Error("This project no longer exists");
      }
      return project;
    },
  }),
};
