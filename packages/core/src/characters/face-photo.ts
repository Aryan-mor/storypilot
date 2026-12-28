import { randomUUID } from "node:crypto";
import type { CharacterId } from "@packages/db/characters/character-id";
import { setFacePhoto } from "@packages/db/characters/query";
import type { Database } from "@packages/db/database";
import type { PictureFile } from "@packages/protocol/files";
import { savePicture } from "../pictures/picture-files";
import { mustFindCharacter } from "./must-find-character";

/** Takes the user's photo as the face that the identity sheet is drawn with. */
export const chooseFacePhoto = async (
  { db, folder }: { db: Database; folder: string },
  id: CharacterId,
  file: PictureFile,
): Promise<{ ok: true }> => {
  mustFindCharacter(db, id);
  setFacePhoto(db, id, await savePicture(folder, randomUUID(), file));
  return { ok: true };
};
