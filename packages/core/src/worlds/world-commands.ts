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
  type KindText,
} from "@packages/db/worlds/query";
import type { OwnKind } from "@packages/db/worlds/table";
import {
  kindSchema,
  ownWorldIdSchema,
  worldIdSchema,
  type OwnKindId,
} from "@packages/db/worlds/world-id";
import {
  isBuiltInKind,
  isBuiltInWorld,
  MEDIUMS,
  SUBJECTS,
  type Kind,
  type WorldId,
} from "@packages/db/worlds/worlds";
import { MAX_DESCRIPTION_LENGTH } from "../characters/character-limits";
import { defineCommand } from "../define-command";
import { nameSchema } from "../name-schema";
import { listAddedKinds, shippedKindNames } from "./added-kinds";
import { checkSubject } from "./child-safety";
import { cloneWorld } from "./clone-world";
import { describeBuiltInWorld, describeOwnWorld, describeWorlds } from "./describe-world";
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
    "What is always true for the body of this kind, such as wings or a curly tail",
  ),
  clothes: optionalText(MAX_CLOTHES_LENGTH).describe(
    "The basic outfit in words, as its picture shows it. Needed for adults and children. For an animal only what it always wears, such as a red collar",
  ),
  firstDescription: nameSchema("Describe a first character", MAX_DESCRIPTION_LENGTH).describe(
    "What the description of a new character of this kind starts with",
  ),
  name: nameSchema("Give the kind a name", MAX_KIND_NAME_LENGTH),
  subject: z
    .enum(SUBJECTS)
    .optional()
    .describe(
      "What this kind is: adult (the default for a new one), child or animal. Use child for anyone under 18: a child is always fully dressed, is drawn from words only, and nothing about them may name undress, a fitted body or romance",
    ),
};

/** Refuses words that do not fit what the kind is, and an outfit that was left out. */
const kindText = (text: KindText): KindText => {
  const { body, clothes, firstDescription, name, subject } = text;
  if (subject !== "animal" && !clothes) {
    throw new Error("Describe the basic outfit");
  }
  checkSubject(subject, name, firstDescription, clothes, body);
  return text;
};

const checkKindName = (db: Database, worldId: WorldId, name: string, id?: OwnKindId): void => {
  const others = isBuiltInWorld(worldId)
    ? [...shippedKindNames(worldId), ...listAddedKinds(db, worldId)]
    : listKinds(db, worldId);
  checkName(name, others, id);
};

const isWorldInUse = (db: Database, id: string): boolean =>
  [...listCharacters(db), ...listPlaces(db), ...listStories(db)].some(({ world }) => world === id);

const describeKindWorld = (db: Database, worldId: WorldId) =>
  isBuiltInWorld(worldId)
    ? describeBuiltInWorld(db, worldId)
    : describeOwnWorld(db, mustFindOwnWorld(db, worldId));

const mustBeAddedKind = (db: Database, id: Kind): OwnKind => {
  if (isBuiltInKind(id)) {
    throw new Error("The kinds that come with the app cannot be changed or deleted");
  }
  return mustFindKind(db, id);
};

const checkUnused = (db: Database, id: Kind): void => {
  const users = listCharacters(db)
    .filter(({ kind }) => kind === id)
    .map(({ name }) => `"${name}"`);
  if (users.length === 1) {
    throw new Error(`${users.join()} is a character of this kind. Delete it first`);
  }
  if (users.length > 1) {
    throw new Error(`${users.join(", ")} are characters of this kind. Delete them first`);
  }
};

export const WORLD_COMMANDS = {
  "worlds.addKind": defineCommand({
    description:
      "Add a kind of character to any world, also one of the app, such as old man, elf, dog or cat. An adult kind then needs an outfit picture, which the user gives it in the app, or an agent with worlds_drawOutfit or worlds_chooseOutfit. A child or an animal is drawn from words.",
    effect: "write",
    input: z.object({ ...KIND_TEXT, worldId: worldIdSchema }),
    run: ({ db }, { body = "", clothes = "", subject = "adult", worldId, ...text }) => {
      if (!isBuiltInWorld(worldId)) {
        mustFindOwnWorld(db, worldId);
      }
      checkKindName(db, worldId, text.name);
      insertKind(db, worldId, kindText({ ...text, body, clothes, subject }));
      return describeKindWorld(db, worldId);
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
      "Delete a kind that the user added, for good. This cannot be undone. The kinds that come with the app cannot be deleted, nor can a kind that a character has.",
    effect: "delete",
    input: z.object({ id: kindSchema }),
    run: ({ db }, { id }) => {
      const kind = mustBeAddedKind(db, id);
      checkUnused(db, kind.id);
      deleteKind(db, kind.id);
    },
  }),
  "worlds.list": defineCommand({
    description:
      "List the worlds, those of the app first. A world says how a story is drawn. Each story, character and place belongs to one, and an episode takes only characters and places of the world of its story. kinds are the kinds of character that a world has, with the basic outfit of each. subject says whether a kind is an adult, a child or an animal. To a world of the app only kinds can be added, and those can be changed and deleted (isBuiltIn false). To change anything else of it, copy it with worlds.clone.",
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
      "Change a kind that the user added. A new outfit, body or subject withdraws the user's approval of the sheets of its characters.",
    effect: "write",
    input: z.object({ ...KIND_TEXT, id: kindSchema }),
    run: ({ db }, { id, ...changes }) => {
      const old = mustBeAddedKind(db, id);
      checkKindName(db, old.worldId, changes.name, old.id);
      const text = kindText({
        body: changes.body ?? old.body,
        clothes: changes.clothes ?? old.clothes,
        firstDescription: changes.firstDescription,
        name: changes.name,
        subject: changes.subject ?? old.subject,
      });
      const isRedrawn = (["body", "clothes", "subject"] as const).some(
        (key) => text[key] !== old[key],
      );
      if (isRedrawn) {
        withdrawKind(db, old.id);
      }
      updateKind(db, old.id, text);
      return describeKindWorld(db, old.worldId);
    },
  }),
};
