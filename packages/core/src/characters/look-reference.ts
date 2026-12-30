import { randomUUID } from "node:crypto";
import type { LookId } from "@packages/db/characters/character-id";
import { setLookReference, withdrawLook } from "@packages/db/characters/look-query";
import type { Database } from "@packages/db/database";
import type { PictureFile } from "@packages/pictures/picture-file";
import { savePicture } from "../pictures/picture-files";
import { mustFindWorld } from "../worlds/must-find-world";
import { subjectOf } from "../worlds/subject-of";
import { mustFindCharacter, mustFindLook } from "./must-find-character";

/** Takes the user's picture as what the outfit sheet of a look is drawn after. The old sheet needs approval again. */
export const chooseLookReference = async (
  { db, folder }: { db: Database; folder: string },
  id: LookId,
  file: PictureFile,
): Promise<{ ok: true }> => {
  const { kind, world } = mustFindCharacter(db, mustFindLook(db, id).characterId);
  if (subjectOf(mustFindWorld(db, world), kind) === "child") {
    throw new Error("A child is drawn from words only, without a reference picture");
  }
  setLookReference(db, id, await savePicture(folder, randomUUID(), file));
  withdrawLook(db, id);
  return { ok: true };
};
