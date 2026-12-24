import { z } from "zod";
import { projectIdSchema } from "@packages/db/projects/project-id";
import {
  deleteProject,
  insertProject,
  listProjects,
  renameProject,
} from "@packages/db/projects/query";
import { listStories } from "@packages/db/stories/query";
import { defineCommand } from "../define-command";
import { nameSchema } from "../name-schema";
import { PROJECT_GONE } from "../problem";
import { MAX_PROJECT_NAME_LENGTH } from "./project-limits";

const projectNameSchema = nameSchema("Give the project a name", MAX_PROJECT_NAME_LENGTH);

export const PROJECT_COMMANDS = {
  "projects.create": defineCommand({
    description: "Create a project. A project holds stories.",
    effect: "write",
    input: z.object({ name: projectNameSchema }),
    run: ({ db }, { name }) => insertProject(db, name),
  }),
  "projects.delete": defineCommand({
    description:
      "Delete an empty project for good. This cannot be undone. Its stories must be deleted first.",
    effect: "delete",
    input: z.object({ id: projectIdSchema }),
    run: ({ db }, { id }) => {
      if (listStories(db, id).length > 0) {
        throw new Error("Delete the stories of this project first");
      }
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
    input: z.object({ id: projectIdSchema, name: projectNameSchema }),
    run: ({ db }, { id, name }) => {
      const project = renameProject(db, id, name);
      if (!project) {
        throw new Error(PROJECT_GONE);
      }
      return project;
    },
  }),
};
