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
  setFacePhoto,
  updateCharacter,
  withdrawIdentity,
} from "@packages/db/characters/query";
import type { Character, Look } from "@packages/db/characters/table";
import type { Database } from "@packages/db/database";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { languageSchema } from "@packages/db/episodes/languages";
import { findEpisode } from "@packages/db/episodes/query";
import { isInScript } from "@packages/db/scripts/query";
import { chooseCharacterVoice, listCharacterVoices } from "@packages/db/voices/query";
import { kindSchema, worldIdSchema } from "@packages/db/worlds/world-id";
import { defineCommand } from "../define-command";
import { addToCast } from "../episodes/choose-cast";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { nameSchema } from "../name-schema";
import { mustFindStory } from "../stories/must-find-story";
import { mustKnownLanguageInUse } from "../stories/story-languages";
import { checkKind, worldOfNew } from "../worlds/check-world";
import {
  MAX_CHARACTER_NAME_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  MAX_VOICE_LENGTH,
} from "./character-limits";
import { checkChildText } from "./check-child-text";
import { mustFindCharacter } from "./must-find-character";
import { isOutdated } from "./sheets";

const TEXT = {
  description: nameSchema("Describe how the character looks", MAX_DESCRIPTION_LENGTH).describe(
    "Age, build, skin, hair, eyes, face and marks. Other clothes are looks. An adult, unless the kind is for a child (subject child in worlds.list) or an animal. For a child give age, height, skin, hair, eyes and face only.",
  ),
  name: nameSchema("Give the character a name", MAX_CHARACTER_NAME_LENGTH),
};

const KIND = kindSchema.describe(
  "Decides the basic outfit that the character wears on their own sheet. The world of the character has to have it, see worlds.list",
);

const describeCharacter = (
  db: Database,
  character: Character,
  looks: readonly Look[] = listLooks(db, character.id),
) => ({
  ...character,
  extraVoices: listCharacterVoices(db, character.id),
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
      language: languageSchema.optional(),
      voice: nameSchema("Enter a voice", MAX_VOICE_LENGTH),
    }),
    run: ({ db }, { id, language, voice }) => {
      mustFindCharacter(db, id);
      if (language) {
        mustKnownLanguageInUse(db, language);
        chooseCharacterVoice(db, id, language, voice);
      } else {
        chooseVoice(db, id, voice);
      }
      return describeCharacter(db, mustFindCharacter(db, id));
    },
  }),
  "characters.create": defineCommand({
    description:
      "Add a character to the library, which all projects share. With episodeId, that episode and its project use it too. Its sheet is drawn and approved afterwards, by the user in the app or with characters_drawSheet and characters_approveSheet. Add another outfit or condition of it as a look. The world of a character cannot be changed later.",
    effect: "write",
    input: z.object({
      ...TEXT,
      episodeId: episodeIdSchema.optional(),
      kind: KIND,
      world: worldIdSchema
        .optional()
        .describe("From worlds.list. Left out, it is that of the episode, or else real"),
    }),
    run: ({ db }, { episodeId, world, ...text }) => {
      const episode = episodeId ? mustFindEpisode(db, episodeId) : undefined;
      const storyWorld = episode && mustFindStory(db, episode.storyId).world;
      const own = worldOfNew(db, world, storyWorld);
      checkKind(db, own, text.kind);
      checkChildText(db, { kind: text.kind, world: own }, text.name, text.description);
      const character = insertCharacter(db, { ...text, world: own });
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
      "List the characters of the library, or of one episode, with their looks and the projects that use them. picture is the identity sheet of a character, in the basic outfit of its kind (without a kind, the clothes of its description), and the outfit sheet of a look. One without approvedAt still waits for the user. isOutdated means that the sheet shows an older identity sheet. A script that names no look shows the character as on the identity sheet. onlyIn is the title of the only story that can use a look. An episode lists only the looks that its story can use. voice is the name of its voice, and a character without one cannot be recorded yet. facePhoto is a photo of the user's own: the identity sheet is drawn with its face. referencePicture of a look is a picture of the user's own that its outfit sheet is drawn after. The user sets either one in the app, or an agent with characters_chooseFacePhoto and looks_chooseReference.",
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
  "characters.removeFacePhoto": defineCommand({
    description:
      "Stop drawing the identity sheet of a character with the face of the user's photo. The sheets and their approvals stay. The picture file is kept, and characters_chooseFacePhoto or the app can set a photo again.",
    effect: "write",
    input: z.object({ id: characterIdSchema }),
    run: ({ db }, { id }) => {
      mustFindCharacter(db, id);
      setFacePhoto(db, id, null);
      return describeCharacter(db, mustFindCharacter(db, id));
    },
  }),
  "characters.update": defineCommand({
    description:
      "Change the name, description and kind of a character. A new description or kind withdraws the user's approval of all its sheets. An episode keeps the sheets that its shots were drawn from.",
    effect: "write",
    // Strict, so that a caller who still sends the old `gender` is told, instead of nothing changing.
    input: z.strictObject({ ...TEXT, id: characterIdSchema, kind: KIND.optional() }),
    run: ({ db }, { id, ...text }) => {
      const { description, kind, world } = mustFindCharacter(db, id);
      if (text.kind) {
        checkKind(db, world, text.kind);
      }
      checkChildText(db, { kind: text.kind ?? kind, world }, text.name, text.description);
      if (description !== text.description || (text.kind && text.kind !== kind)) {
        withdrawIdentity(db, id);
      }
      updateCharacter(db, id, text);
      return describeCharacter(db, mustFindCharacter(db, id));
    },
  }),
};
