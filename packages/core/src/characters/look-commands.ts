import { z } from "zod";
import { characterIdSchema, lookIdSchema } from "@packages/db/characters/character-id";
import type { CharacterId, LookId } from "@packages/db/characters/character-id";
import {
  deleteLook,
  insertLook,
  listLooks,
  setLookReference,
  shareLook,
  updateLook,
  withdrawLook,
} from "@packages/db/characters/look-query";
import type { Database } from "@packages/db/database";
import { isLookInScript } from "@packages/db/scripts/query";
import { defineCommand } from "../define-command";
import { nameSchema } from "../name-schema";
import { MAX_LOOK_NAME_LENGTH, MAX_OUTFIT_LENGTH } from "./character-limits";
import { checkChildText } from "./check-child-text";
import { mustFindCharacter, mustFindLook } from "./must-find-character";

export const outfitSchema = nameSchema(
  "Describe what the character wears",
  MAX_OUTFIT_LENGTH,
).describe("Clothes, shoes, accessories and condition, such as an arm in a cast.");

const TEXT = {
  name: nameSchema("Give the look a name", MAX_LOOK_NAME_LENGTH),
  outfit: outfitSchema,
};

/** Scripts name a look of a character. */
const checkName = (db: Database, characterId: CharacterId, name: string, id?: LookId): void => {
  if (listLooks(db, characterId).some((look) => look.name === name && look.id !== id)) {
    throw new Error(`This character already has a look with the name "${name}"`);
  }
};

export const LOOK_COMMANDS = {
  "looks.create": defineCommand({
    description:
      "Add a look to a character: another outfit or condition of the same person. Face, hair and body stay the same. All stories can use it. Its sheet is drawn and approved afterwards, by the user in the app or with looks_drawSheet and looks_approveSheet.",
    effect: "write",
    input: z.object({ ...TEXT, characterId: characterIdSchema }),
    run: ({ db }, { characterId, ...text }) => {
      const character = mustFindCharacter(db, characterId);
      checkName(db, characterId, text.name);
      checkChildText(db, character, text.name, text.outfit);
      return insertLook(db, characterId, text);
    },
  }),
  "looks.delete": defineCommand({
    description:
      "Delete a look for good. This cannot be undone. The picture file is kept. One that is in a script cannot be deleted.",
    effect: "delete",
    input: z.object({ id: lookIdSchema }),
    run: ({ db }, { id }) => {
      mustFindLook(db, id);
      if (isLookInScript(db, id)) {
        throw new Error(
          "This look is in the script of an episode. Take it out of the script first",
        );
      }
      deleteLook(db, id);
    },
  }),
  "looks.removeReference": defineCommand({
    description:
      "Stop drawing the outfit sheet of a look after the user's reference picture. It withdraws the user's approval of the sheet. The picture file is kept, and looks_chooseReference or the app can set one again.",
    effect: "write",
    input: z.object({ id: lookIdSchema }),
    run: ({ db }, { id }) => {
      mustFindLook(db, id);
      setLookReference(db, id, null);
      withdrawLook(db, id);
    },
  }),
  "looks.share": defineCommand({
    description:
      "Let all stories use a look that a script added. Until then only its own story can, and deleting that story deletes the look.",
    effect: "write",
    input: z.object({ id: lookIdSchema }),
    run: ({ db }, { id }) => {
      mustFindLook(db, id);
      shareLook(db, id);
    },
  }),
  "looks.update": defineCommand({
    description:
      "Change the name and outfit of a look. A new outfit withdraws the user's approval of its sheet. An episode keeps the sheet that its shots were drawn from.",
    effect: "write",
    input: z.object({ ...TEXT, id: lookIdSchema }),
    run: ({ db }, { id, ...text }) => {
      const { characterId, outfit } = mustFindLook(db, id);
      checkName(db, characterId, text.name, id);
      checkChildText(db, mustFindCharacter(db, characterId), text.name, text.outfit);
      if (outfit !== text.outfit) {
        withdrawLook(db, id);
      }
      updateLook(db, id, text);
      return mustFindLook(db, id);
    },
  }),
};
