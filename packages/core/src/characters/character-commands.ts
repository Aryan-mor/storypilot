import { z } from "zod";
import { characterIdSchema } from "@packages/db/characters/character-id";
import { findStoryOfLook, listLooks, listStoryLooks } from "@packages/db/characters/look-query";
import {
  chooseVoice,
  deleteCharacter,
  insertCharacter,
  listCast,
  listCharacters,
  listProjectsOf,
  updateCharacter,
  withdrawIdentity,
} from "@packages/db/characters/query";
import type { Character, Look } from "@packages/db/characters/table";
import type { Database } from "@packages/db/database";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { findEpisode } from "@packages/db/episodes/query";
import { isInScript } from "@packages/db/scripts/query";
import { defineCommand } from "../define-command";
import { addToCast } from "../episodes/choose-cast";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { nameSchema } from "../name-schema";
import {
  MAX_CHARACTER_NAME_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  MAX_VOICE_LENGTH,
} from "./character-limits";
import { outfitSchema } from "./look-commands";
import { mustFindCharacter } from "./must-find-character";
import { isOutdated } from "./sheets";

const FIRST_LOOK_NAME = "Main";
/** Named head to toe, because a script writes new looks from these words. */
const FIRST_LOOK_OUTFIT = "A plain white T-shirt, dark blue jeans and white sneakers";

const TEXT = {
  description: nameSchema("Describe how the character looks", MAX_DESCRIPTION_LENGTH).describe(
    "Age, build, skin, hair, eyes, face and marks, without clothes. Adults only.",
  ),
  name: nameSchema("Give the character a name", MAX_CHARACTER_NAME_LENGTH),
};

const describeCharacter = (
  db: Database,
  character: Character,
  looks: readonly Look[] = listLooks(db, character.id),
) => ({
  ...character,
  looks: looks.map((look) => ({
    ...look,
    isOutdated: isOutdated(character, look),
    onlyIn: findStoryOfLook(db, look.id)?.title ?? null,
  })),
  projectIds: listProjectsOf(db, character.id),
});

export const CHARACTER_COMMANDS = {
  "characters.chooseVoice": defineCommand({
    description:
      "Choose the voice of a character, by the name that the user's voice service gives it. In every episode, what the character says then has to be recorded again. The recordings of the old voice come back when it is chosen again.",
    effect: "write",
    input: z.object({
      id: characterIdSchema,
      voice: nameSchema("Enter a voice", MAX_VOICE_LENGTH),
    }),
    run: ({ db }, { id, voice }) => {
      mustFindCharacter(db, id);
      chooseVoice(db, id, voice);
      return describeCharacter(db, mustFindCharacter(db, id));
    },
  }),
  "characters.create": defineCommand({
    description:
      "Add a character with its first look to the library, which all projects share. Without outfit, that look wears plain basic clothes. With episodeId, that episode and its project use it too. The user makes and approves the pictures in the app.",
    effect: "write",
    input: z.object({
      ...TEXT,
      episodeId: episodeIdSchema.optional(),
      outfit: outfitSchema.optional(),
    }),
    run: ({ db }, { episodeId, outfit = FIRST_LOOK_OUTFIT, ...text }) => {
      const episode = episodeId && mustFindEpisode(db, episodeId);
      const character = insertCharacter(db, text, { name: FIRST_LOOK_NAME, outfit });
      if (episode) {
        addToCast(db, episode, character.id);
      }
      return describeCharacter(db, character);
    },
  }),
  "characters.delete": defineCommand({
    description:
      "Delete a character with its looks from the library for good. This cannot be undone. The picture files are kept. A character that is in the script of an episode cannot be deleted.",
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
      "List the characters of the library, or of one episode, with their looks and the projects that use them. picture is the identity sheet of a character and the outfit sheet of a look. One without approvedAt still waits for the user. isOutdated means that the sheet shows an older identity sheet. Scripts use the first look of a character when they name no other. onlyIn is the title of the only story that can use a look. An episode lists only the looks that its story can use. voice is the name of its voice, and a character without one cannot be recorded yet.",
    effect: "read",
    input: z.object({ episodeId: episodeIdSchema.optional() }),
    run: ({ db }, { episodeId }) => {
      if (!episodeId) {
        return listCharacters(db).map((character) => describeCharacter(db, character));
      }
      const episode = findEpisode(db, episodeId);
      if (!episode) {
        return [];
      }
      return listCast(db, episodeId).map((character) =>
        describeCharacter(db, character, listStoryLooks(db, character.id, episode.storyId)),
      );
    },
  }),
  "characters.update": defineCommand({
    description:
      "Change the name and description of a character. A new description withdraws the user's approval of all its sheets. An episode keeps the sheets that its shots were drawn from.",
    effect: "write",
    input: z.object({ ...TEXT, id: characterIdSchema }),
    run: ({ db }, { id, ...text }) => {
      if (mustFindCharacter(db, id).description !== text.description) {
        withdrawIdentity(db, id);
      }
      updateCharacter(db, id, text);
      return describeCharacter(db, mustFindCharacter(db, id));
    },
  }),
};
