import { z } from "zod";
import { listCharacters } from "@packages/db/characters/query";
import type { Database } from "@packages/db/database";
import { listPlaces } from "@packages/db/places/query";
import { listStories } from "@packages/db/stories/query";
import {
  deleteKind,
  deleteOwnWorld,
  insertKind,
  insertOwnWorld,
  listKinds,
  updateKind,
  updateOwnWorld,
} from "@packages/db/worlds/query";
import {
  ownKindIdSchema,
  ownWorldIdSchema,
  worldIdSchema,
  type OwnKindId,
} from "@packages/db/worlds/world-id";
import { MEDIUMS } from "@packages/db/worlds/worlds";
import { MAX_DESCRIPTION_LENGTH } from "../characters/character-limits";
import { defineCommand } from "../define-command";
import { nameSchema } from "../name-schema";
import { cloneWorld } from "./clone-world";
import { describeOwnWorld, describeWorlds } from "./describe-world";
import { mustFindKind, mustFindOwnWorld } from "./must-find-world";
import { withdrawKind, withdrawWorld } from "./withdraw";
import {
  MAX_BACKGROUND_LENGTH,
  MAX_BODY_LENGTH,
  MAX_CLOTHES_LENGTH,
  MAX_FACE_LENGTH,
  MAX_KIND_NAME_LENGTH,
  MAX_STYLE_LENGTH,
  MAX_WORLD_NAME_LENGTH,
} from "./world-limits";
import { checkName, checkWorldName } from "./world-names";

const optionalText = (maxLength: number) =>
  z.string().trim().max(maxLength, `Use at most ${maxLength} characters`).optional();

const WORLD_NAME = nameSchema("Give the world a name", MAX_WORLD_NAME_LENGTH);

const WORLD_TEXT = {
  background: optionalText(MAX_BACKGROUND_LENGTH).describe("How backgrounds look"),
  face: optionalText(MAX_FACE_LENGTH).describe("How faces look"),
  medium: z.enum(MEDIUMS).describe("Whether the pictures are photos or drawings"),
  name: WORLD_NAME,
  style: nameSchema("Say how the pictures look", MAX_STYLE_LENGTH).describe(
    "The art style, in words that every picture of the world is drawn with",
  ),
};

const KIND_TEXT = {
  body: optionalText(MAX_BODY_LENGTH).describe(
    "What is always true for the body of this kind, such as wings. Characters are adults",
  ),
  clothes: nameSchema("Describe the basic outfit", MAX_CLOTHES_LENGTH).describe(
    "The basic outfit in words, as its picture shows it",
  ),
  firstDescription: nameSchema("Describe a first character", MAX_DESCRIPTION_LENGTH).describe(
    "What the description of a new character of this kind starts with. An adult",
  ),
  name: nameSchema("Give the kind a name", MAX_KIND_NAME_LENGTH),
};

const isWorldInUse = (db: Database, id: string): boolean =>
  [...listCharacters(db), ...listPlaces(db), ...listStories(db)].some(({ world }) => world === id);

const describeKindWorld = (db: Database, id: OwnKindId) =>
  describeOwnWorld(db, mustFindOwnWorld(db, mustFindKind(db, id).worldId));

export const WORLD_COMMANDS = {
  "worlds.addKind": defineCommand({
    description:
      "Add a kind of character to a world that the user made, such as woman, man or elf. The user then gives it an outfit picture in the app, which its sheets need.",
    effect: "write",
    input: z.object({ ...KIND_TEXT, worldId: ownWorldIdSchema }),
    run: ({ db }, { body = "", worldId, ...text }) => {
      const world = mustFindOwnWorld(db, worldId);
      checkName(text.name, listKinds(db, worldId));
      insertKind(db, worldId, { ...text, body });
      return describeOwnWorld(db, world);
    },
  }),
  "worlds.clone": defineCommand({
    description:
      "Make a new world of the user as a copy of any world, also one of the app, with its kinds and outfit pictures. Change it then with worlds.update and worlds.updateKind.",
    effect: "write",
    input: z.object({ id: worldIdSchema, name: WORLD_NAME.optional() }),
    run: (context, { id, name }) => describeOwnWorld(context.db, cloneWorld(context, id, name)),
  }),
  "worlds.create": defineCommand({
    description:
      "Create a world of the user, which says how everything in a story is drawn. Add its kinds of character with worlds.addKind.",
    effect: "write",
    input: z.object(WORLD_TEXT),
    run: ({ db }, { background = "", face = "", ...text }) => {
      checkWorldName(db, text.name);
      return describeOwnWorld(db, insertOwnWorld(db, { ...text, background, face }));
    },
  }),
  "worlds.delete": defineCommand({
    description:
      "Delete a world of the user with its kinds for good. This cannot be undone. A world with characters, places or stories cannot be deleted.",
    effect: "delete",
    input: z.object({ id: ownWorldIdSchema }),
    run: ({ db }, { id }) => {
      mustFindOwnWorld(db, id);
      if (isWorldInUse(db, id)) {
        throw new Error("This world has characters, places or stories. Delete them first");
      }
      deleteOwnWorld(db, id);
    },
  }),
  "worlds.deleteKind": defineCommand({
    description:
      "Delete a kind of a world of the user for good. This cannot be undone. A kind with characters cannot be deleted.",
    effect: "delete",
    input: z.object({ id: ownKindIdSchema }),
    run: ({ db }, { id }) => {
      mustFindKind(db, id);
      const user = listCharacters(db).find(({ kind }) => kind === id);
      if (user) {
        throw new Error(`"${user.name}" is a character of this kind. Delete it first`);
      }
      deleteKind(db, id);
    },
  }),
  "worlds.list": defineCommand({
    description:
      "List the worlds, those of the app first. A world says how a story is drawn. Each story, character and place belongs to one, and an episode takes only characters and places of the world of its story. kinds are the kinds of character that a world has, with the basic outfit of each. Only the worlds of the user can be changed. To change one of the app, copy it with worlds.clone.",
    effect: "read",
    input: z.object({}),
    run: ({ db }) => describeWorlds(db),
  }),
  "worlds.update": defineCommand({
    description:
      "Change a world of the user. A new style, face, background or medium withdraws the user's approval of every sheet and place of the world.",
    effect: "write",
    input: z.object({ ...WORLD_TEXT, id: ownWorldIdSchema }),
    run: ({ db }, { id, ...changes }) => {
      const old = mustFindOwnWorld(db, id);
      checkWorldName(db, changes.name, id);
      const text = {
        background: changes.background ?? old.background,
        face: changes.face ?? old.face,
        medium: changes.medium,
        name: changes.name,
        style: changes.style,
      };
      const isRedrawn = (["background", "face", "medium", "style"] as const).some(
        (key) => text[key] !== old[key],
      );
      // Before the new words: after a crash, an approval too few is better than one too many.
      if (isRedrawn) {
        withdrawWorld(db, id);
      }
      updateOwnWorld(db, id, text);
      return describeOwnWorld(db, mustFindOwnWorld(db, id));
    },
  }),
  "worlds.updateKind": defineCommand({
    description:
      "Change a kind of a world of the user. A new outfit or body withdraws the user's approval of the sheets of its characters.",
    effect: "write",
    input: z.object({ ...KIND_TEXT, id: ownKindIdSchema }),
    run: ({ db }, { id, ...changes }) => {
      const old = mustFindKind(db, id);
      checkName(changes.name, listKinds(db, old.worldId), id);
      const text = { ...changes, body: changes.body ?? old.body };
      if (text.clothes !== old.clothes || text.body !== old.body) {
        withdrawKind(db, id);
      }
      updateKind(db, id, text);
      return describeKindWorld(db, id);
    },
  }),
};
