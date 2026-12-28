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
} from "@packages/db/worlds/worlds";
import type { PictureFile } from "@packages/protocol/files";
import { libraryFlowTarget } from "../library/library-flow-target";
import { readPicture, savePicture } from "../pictures/picture-files";
import type { PictureMaker } from "../pictures/picture-maker";
import { withNote } from "../pictures/with-note";
import { REPLACED, type Problem } from "../problem";
import { mustFindKind, mustFindWorld } from "../worlds/must-find-world";
import { mustFindCharacter, mustFindLook } from "./must-find-character";
import { sheetPrompt, withFacePhoto } from "./sheet-prompt";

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

interface SheetOrder {
  /** Whose outfit picture goes to the service after the other references. */
  clothesOf?: Pick<Character, "kind" | "world">;
  /** Goes to the service last, so that the outfit stays image 1. */
  facePhoto?: PictureName | null;
  keep: (picture: PictureName) => void;
  prompt: string;
  references: readonly PictureName[];
}

const approvedIdentity = ({ approvedAt, picture }: Character): PictureName => {
  if (!approvedAt || !picture) {
    throw new Error("Approve the identity sheet first");
  }
  return picture;
};

/** The outfit sheet shows the face of an older identity sheet. */
export const isOutdated = (character: Character, { drawnFrom, picture }: Look): boolean =>
  picture !== null && drawnFrom !== character.picture;

const identityOrder = (db: Database, id: CharacterId): SheetOrder => {
  const character = mustFindCharacter(db, id);
  return {
    clothesOf: character,
    facePhoto: character.facePhoto,
    keep: (picture) => {
      mustFindCharacter(db, id);
      saveIdentity(db, id, picture);
    },
    prompt: sheetPrompt(mustFindWorld(db, character.world), character),
    references: [],
  };
};

const outfitOrder = (db: Database, id: LookId): SheetOrder => {
  const { characterId, outfit } = mustFindLook(db, id);
  const character = mustFindCharacter(db, characterId);
  const drawnFrom = approvedIdentity(character);
  return {
    keep: (picture) => {
      mustFindLook(db, id);
      saveOutfit(db, id, { drawnFrom, picture });
    },
    prompt: sheetPrompt(mustFindWorld(db, character.world), character, outfit),
    references: [drawnFrom],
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
  if (isBuiltInWorld(world)) {
    const file = isBuiltInKind(kind) ? clothes[world][kind] : undefined;
    if (!file) {
      throw new Error(`There is no outfit picture for the ${kind} of the ${world} world`);
    }
    return [{ bytes: new Uint8Array(await readFile(file)), mediaType: "image/jpeg" }];
  }
  const { name, picture } = mustFindKind(db, kind);
  if (!picture) {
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
  const { clothesOf, facePhoto, keep, prompt, references } = orderOf(db, sheet);
  const read = (picture: PictureName) => readPicture(folder, picture);
  const files = await Promise.all(references.map(read));
  const outfit = clothesOf ? await readClothes({ clothes, db, folder }, clothesOf) : [];
  const face = facePhoto ? [await read(facePhoto)] : [];
  const attached = [...files, ...outfit, ...face];
  const text = facePhoto ? withFacePhoto(prompt, attached.length) : prompt;
  return pictures.start({
    onSaved: keep,
    references: attached,
    request: { prompt: withNote(text, note), shape: "16:9", size: "2k" },
    target: libraryFlowTarget(db),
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

/** Only for the user's own click. This must never become a command, because an agent could run it. */
export const approveCharacterSheet = (db: Database, sheet: SheetId, picture: PictureName): void => {
  const isApproved =
    sheet.kind === "identity"
      ? approveIdentity(db, sheet.characterId, picture)
      : approveLook(db, sheet.lookId, picture);
  if (!isApproved) {
    throw new Error(REPLACED);
  }
};
