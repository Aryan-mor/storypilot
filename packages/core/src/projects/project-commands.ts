import { z } from "zod";
import { characterIdSchema } from "@packages/db/characters/character-id";
import { placeIdSchema } from "@packages/db/places/place-id";
import { projectIdSchema } from "@packages/db/projects/project-id";
import {
  chooseProjectCharacters,
  chooseProjectPlaces,
  deleteProject,
  findProject,
  insertProject,
  listProjects,
  renameProject,
} from "@packages/db/projects/query";
import { listStories } from "@packages/db/stories/query";
import { mustFindCharacter } from "../characters/must-find-character";
import { defineCommand } from "../define-command";
import { nameSchema } from "../name-schema";
import { mustFindPlace } from "../places/must-find-place";
import { PROJECT_GONE } from "../problem";
import { MAX_PROJECT_NAME_LENGTH } from "./project-limits";

const projectNameSchema = nameSchema("Give the project a name", MAX_PROJECT_NAME_LENGTH);

export const PROJECT_COMMANDS = {
  "projects.chooseCharacters": defineCommand({
    description:
      "Replace which characters of the library a project uses. The app offers these for its episodes. An episode that already has a character keeps it.",
    effect: "write",
    input: z.object({ characterIds: z.array(characterIdSchema), id: projectIdSchema }),
    run: ({ db }, { characterIds, id }) => {
      if (!findProject(db, id)) {
        throw new Error(PROJECT_GONE);
      }
      for (const characterId of characterIds) {
        mustFindCharacter(db, characterId);
      }
      chooseProjectCharacters(db, id, characterIds);
    },
  }),
  "projects.choosePlaces": defineCommand({
    description:
      "Replace which places of the library a project uses. The app offers these for its episodes. An episode that already has a place keeps it.",
    effect: "write",
    input: z.object({ id: projectIdSchema, placeIds: z.array(placeIdSchema) }),
    run: ({ db }, { id, placeIds }) => {
      if (!findProject(db, id)) {
        throw new Error(PROJECT_GONE);
      }
      for (const placeId of placeIds) {
        mustFindPlace(db, placeId);
      }
      chooseProjectPlaces(db, id, placeIds);
    },
  }),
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
