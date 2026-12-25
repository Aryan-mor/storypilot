import { z } from "zod";
import { characterIdSchema } from "@packages/db/characters/character-id";
import {
  deleteCharacter,
  insertCharacter,
  listCharacters,
  updateCharacter,
  type CharacterText,
} from "@packages/db/characters/query";
import { SHEET_KINDS, type SheetKind } from "@packages/db/characters/sheet-kinds";
import { listSheets, withdrawApprovals } from "@packages/db/characters/sheet-query";
import type { Character } from "@packages/db/characters/table";
import type { Database } from "@packages/db/database";
import { isInScript } from "@packages/db/scripts/query";
import { storyIdSchema } from "@packages/db/stories/story-id";
import { defineCommand } from "../define-command";
import { nameSchema } from "../name-schema";
import { mustFindStory } from "../stories/must-find-story";
import {
  MAX_CHARACTER_NAME_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  MAX_OUTFIT_LENGTH,
} from "./character-limits";
import { mustFindCharacter } from "./must-find-character";

const TEXT = {
  description: nameSchema("Describe how the character looks", MAX_DESCRIPTION_LENGTH).describe(
    "Age, build, skin, hair, eyes, face and marks, without clothes. Adults only.",
  ),
  name: nameSchema("Give the character a name", MAX_CHARACTER_NAME_LENGTH),
  outfit: nameSchema("Describe what the character wears", MAX_OUTFIT_LENGTH).describe(
    "Clothes, shoes and accessories.",
  ),
};

/** Sheets that no longer show what the text says. */
const outdatedSheets = (old: CharacterText, next: CharacterText): readonly SheetKind[] => {
  if (old.description !== next.description) {
    return SHEET_KINDS;
  }
  return old.outfit === next.outfit ? [] : ["outfit"];
};

const withSheets = (db: Database, character: Character) => ({
  ...character,
  sheets: listSheets(db, character.id),
});

export const CHARACTER_COMMANDS = {
  "characters.create": defineCommand({
    description: "Add a character to a story. The user makes and approves the pictures in the app.",
    effect: "write",
    input: z.object({ ...TEXT, storyId: storyIdSchema }),
    run: ({ db }, { storyId, ...text }) => {
      mustFindStory(db, storyId);
      return withSheets(db, insertCharacter(db, storyId, text));
    },
  }),
  "characters.delete": defineCommand({
    description:
      "Delete a character and its sheets for good. This cannot be undone. The picture files are kept. A character that is in the script of an episode cannot be deleted.",
    effect: "delete",
    input: z.object({ id: characterIdSchema }),
    run: ({ db }, { id }) => {
      if (isInScript(db, id)) {
        throw new Error(
          "This character is in the script of an episode. Take it out of the script first",
        );
      }
      deleteCharacter(db, id);
    },
  }),
  "characters.list": defineCommand({
    description:
      "List the characters of a story with their sheets. A sheet without approvedAt still waits for the user.",
    effect: "read",
    input: z.object({ storyId: storyIdSchema }),
    run: ({ db }, { storyId }) =>
      listCharacters(db, storyId).map((character) => withSheets(db, character)),
  }),
  "characters.update": defineCommand({
    description:
      "Change the name, looks and outfit of a character. New looks or a new outfit withdraw the user's approval of the sheets that show them.",
    effect: "write",
    input: z.object({ ...TEXT, id: characterIdSchema }),
    run: ({ db }, { id, ...text }) => {
      withdrawApprovals(db, id, outdatedSheets(mustFindCharacter(db, id), text));
      updateCharacter(db, id, text);
      return withSheets(db, mustFindCharacter(db, id));
    },
  }),
};
