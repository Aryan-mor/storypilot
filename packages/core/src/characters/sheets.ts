import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { CharacterId, LookId } from "@packages/db/characters/character-id";
import { approveOutfit, saveOutfit } from "@packages/db/characters/look-query";
import { approveIdentity, saveIdentity } from "@packages/db/characters/query";
import type { Character, Look } from "@packages/db/characters/table";
import type { Database } from "@packages/db/database";
import type { PictureName } from "@packages/db/pictures/picture-name";
import {
  isBuiltInKind,
  isBuiltInWorld,
  type BuiltInKind,
  type BuiltInWorld,
  type Subject,
} from "@packages/db/worlds/worlds";
import type { PictureFile } from "@packages/pictures/picture-file";
import { libraryPictureProject } from "../library/library-picture-project";
import { readPicture, savePicture } from "../pictures/picture-files";
import type { PictureMaker } from "../pictures/picture-maker";
import { withNote } from "../pictures/with-note";
import { REPLACED, type Problem } from "../problem";
import { checkChildWords } from "../worlds/child-safety";
import { mustFindKind, mustFindWorld } from "../worlds/must-find-world";
import { subjectOf } from "../worlds/subject-of";
import { mustFindCharacter, mustFindLook } from "./must-find-character";
import {
  sheetPrompt,
  withClothesPicture,
  withFacePhoto,
  withReferencePicture,
} from "./sheet-prompt";

/** The identity sheet of a character, or the outfit sheet of one of its looks. */
export type SheetId =
  { characterId: CharacterId; kind: "identity" } | { kind: "outfit"; lookId: LookId };

export type ClothesFiles = Record<BuiltInWorld, Partial<Record<BuiltInKind, string>>>;

interface SheetTools {
  /** The path of the outfit picture of each kind in each world of the app, a JPEG. */
  clothes: ClothesFiles;
  db: Database;
  /** Where the pictures are saved. */
  folder: string;
  pictures: PictureMaker;
}

/** A picture that the user chose, and the words that say what it is. */
interface OwnPicture {
  describe: (prompt: string, image: number, subject: Subject) => string;
  name: "face photo" | "reference picture";
  picture: PictureName;
}

interface SheetOrder {
  /** Whose outfit picture goes to the service after the other references. */
  clothesOf?: Pick<Character, "kind" | "world">;
  keep: (picture: PictureName) => void;
  /** Goes to the service last, so that the outfit or the identity sheet stays image 1. */
  own?: OwnPicture | undefined;
  prompt: string;
  references: readonly PictureName[];
  subject: Subject;
}

const approvedIdentity = ({ approvedAt, picture }: Character): PictureName => {
  if (!approvedAt || !picture) {
    throw new Error("Approve the identity sheet first");
  }
  return picture;
};

const ownPicture = (
  name: OwnPicture["name"],
  picture: PictureName | null,
  describe: OwnPicture["describe"],
): OwnPicture | undefined => (picture ? { describe, name, picture } : undefined);

/** The outfit sheet shows the face of an older identity sheet. */
export const isOutdated = (character: Character, { drawnFrom, picture }: Look): boolean =>
  picture !== null && drawnFrom !== character.picture;

const identityOrder = (db: Database, id: CharacterId): SheetOrder => {
  const character = mustFindCharacter(db, id);
  const world = mustFindWorld(db, character.world);
  return {
    clothesOf: character,
    keep: (picture) => {
      mustFindCharacter(db, id);
      saveIdentity(db, id, picture);
    },
    own: ownPicture("face photo", character.facePhoto, withFacePhoto),
    prompt: sheetPrompt(world, character),
    references: [],
    subject: subjectOf(world, character.kind),
  };
};

const outfitOrder = (db: Database, id: LookId): SheetOrder => {
  const { characterId, outfit, referencePicture } = mustFindLook(db, id);
  const character = mustFindCharacter(db, characterId);
  const drawnFrom = approvedIdentity(character);
  const world = mustFindWorld(db, character.world);
  return {
    keep: (picture) => {
      mustFindLook(db, id);
      saveOutfit(db, id, { drawnFrom, picture });
    },
    own: ownPicture("reference picture", referencePicture, withReferencePicture),
    prompt: sheetPrompt(world, character, outfit),
    references: [drawnFrom],
    subject: subjectOf(world, character.kind),
  };
};

const orderOf = (db: Database, sheet: SheetId): SheetOrder =>
  sheet.kind === "identity" ? identityOrder(db, sheet.characterId) : outfitOrder(db, sheet.lookId);

/** Takes the user's own picture as the sheet, which then waits for approval like a drawn one. */
export const chooseSheet = async (
  { db, folder }: Pick<SheetTools, "db" | "folder">,
  sheet: SheetId,
  file: PictureFile,
): Promise<{ ok: true }> => {
  const { keep } = orderOf(db, sheet);
  keep(await savePicture(folder, randomUUID(), file));
  return { ok: true };
};

const readClothes = async (
  { clothes, db, folder }: Pick<SheetTools, "clothes" | "db" | "folder">,
  { kind, world }: Pick<Character, "kind" | "world">,
): Promise<PictureFile[]> => {
  if (!kind) {
    return [];
  }
  // An animal wears what its words say. A child wears the outfit picture of its kind, like an adult.
  const subject = subjectOf(mustFindWorld(db, world), kind);
  if (subject === "animal") {
    return [];
  }
  if (isBuiltInWorld(world) && isBuiltInKind(kind)) {
    const file = clothes[world][kind];
    if (!file) {
      throw new Error(`There is no outfit picture for the ${kind} of the ${world} world`);
    }
    return [{ bytes: new Uint8Array(await readFile(file)), mediaType: "image/jpeg" }];
  }
  const { name, picture } = mustFindKind(db, kind);
  if (!picture) {
    // A child kind without one is still drawn, from the clothes in its words.
    if (subject === "child") {
      return [];
    }
    throw new Error(`Give the kind "${name}" an outfit picture first, on the Worlds page`);
  }
  return [await readPicture(folder, picture)];
};

/** Has a sheet drawn, which then waits for the user's approval. */
export const startSheet = async (
  { clothes, db, folder, pictures }: SheetTools,
  sheet: SheetId,
  /** What to do differently this time. */
  note?: string,
): Promise<Problem | { ok: true }> => {
  const { clothesOf, keep, own, prompt, references, subject } = orderOf(db, sheet);
  if (subject === "child" && own) {
    throw new Error(`A child is drawn from words only. Remove the ${own.name} first`);
  }
  const read = (picture: PictureName) => readPicture(folder, picture);
  const files = await Promise.all(references.map(read));
  const outfit = clothesOf ? await readClothes({ clothes, db, folder }, clothesOf) : [];
  const chosen = own ? [await read(own.picture)] : [];
  const attached = [...files, ...outfit, ...chosen];
  const dressed = outfit.length > 0 && subject === "child" ? withClothesPicture(prompt) : prompt;
  const text = own ? own.describe(dressed, attached.length, subject) : dressed;
  const whole = withNote(text, note);
  if (subject === "child") {
    checkChildWords(whole);
  }
  return pictures.start({
    onSaved: keep,
    references: attached,
    request: { prompt: whole, shape: "16:9", size: "2k" },
    target: libraryPictureProject(db),
  });
};

const approveLook = (db: Database, id: LookId, picture: PictureName): boolean => {
  const look = mustFindLook(db, id);
  const character = mustFindCharacter(db, look.characterId);
  approvedIdentity(character);
  if (isOutdated(character, look)) {
    throw new Error("This sheet shows the old identity sheet. Make it again first");
  }
  return approveOutfit(db, id, picture);
};

/** For the user's click, or their agent through the MCP tool for it. Never a command. */
export const approveCharacterSheet = (db: Database, sheet: SheetId, picture: PictureName): void => {
  if (sheet.kind === "identity") {
    mustFindCharacter(db, sheet.characterId);
  }
  const isApproved =
    sheet.kind === "identity"
      ? approveIdentity(db, sheet.characterId, picture)
      : approveLook(db, sheet.lookId, picture);
  if (!isApproved) {
    throw new Error(REPLACED);
  }
};
