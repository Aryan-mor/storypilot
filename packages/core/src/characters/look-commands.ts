import { z } from "zod";
import { characterIdSchema, lookIdSchema } from "@packages/db/characters/character-id";
import {
  deleteLook,
  insertLook,
  updateLook,
  withdrawLook,
} from "@packages/db/characters/look-query";
import { defineCommand } from "../define-command";
import { nameSchema } from "../name-schema";
import { MAX_LOOK_NAME_LENGTH, MAX_OUTFIT_LENGTH } from "./character-limits";
import { firstLook, mustFindCharacter, mustFindLook } from "./must-find-character";

export const outfitSchema = nameSchema(
  "Describe what the character wears",
  MAX_OUTFIT_LENGTH,
).describe("Clothes, shoes, accessories and condition, such as an arm in a cast.");

const TEXT = {
  name: nameSchema("Give the look a name", MAX_LOOK_NAME_LENGTH),
  outfit: outfitSchema,
};

export const LOOK_COMMANDS = {
  "looks.create": defineCommand({
    description:
      "Add a look to a character: another outfit or condition of the same person. Scripts use only the first look for now. The user makes and approves its sheet in the app.",
    effect: "write",
    input: z.object({ ...TEXT, characterId: characterIdSchema }),
    run: ({ db }, { characterId, ...text }) => {
      mustFindCharacter(db, characterId);
      return insertLook(db, characterId, text);
    },
  }),
  "looks.delete": defineCommand({
    description:
      "Delete a look for good. This cannot be undone. The picture file is kept. The first look of a character cannot be deleted, because scripts use it.",
    effect: "delete",
    input: z.object({ id: lookIdSchema }),
    run: ({ db }, { id }) => {
      if (firstLook(db, mustFindLook(db, id).characterId).id === id) {
        throw new Error("Scripts use the first look, so it cannot be deleted. Change it instead");
      }
      deleteLook(db, id);
    },
  }),
  "looks.update": defineCommand({
    description:
      "Change the name and outfit of a look. A new outfit withdraws the user's approval of its sheet. An episode keeps the sheet that its shots were drawn from.",
    effect: "write",
    input: z.object({ ...TEXT, id: lookIdSchema }),
    run: ({ db }, { id, ...text }) => {
      if (mustFindLook(db, id).outfit !== text.outfit) {
        withdrawLook(db, id);
      }
      updateLook(db, id, text);
      return mustFindLook(db, id);
    },
  }),
};
