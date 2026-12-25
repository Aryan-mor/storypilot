import type { CharacterId, LookId } from "@packages/db/characters/character-id";
import { approveOutfit, saveOutfit } from "@packages/db/characters/look-query";
import { approveIdentity, saveIdentity } from "@packages/db/characters/query";
import type { Character, Look } from "@packages/db/characters/table";
import type { Database } from "@packages/db/database";
import type { PictureName } from "@packages/db/pictures/picture-name";
import { readPicture } from "../pictures/picture-files";
import type { PictureMaker } from "../pictures/picture-maker";
import { withNote } from "../pictures/with-note";
import type { Problem } from "../problem";
import { libraryFlowTarget } from "./library-flow-target";
import { mustFindCharacter, mustFindLook } from "./must-find-character";
import { sheetPrompt } from "./sheet-prompt";

/** The identity sheet of a character, or the outfit sheet of one of its looks. */
export type SheetId =
  { characterId: CharacterId; kind: "identity" } | { kind: "outfit"; lookId: LookId };

interface SheetTools {
  db: Database;
  /** Where the pictures are saved. */
  folder: string;
  pictures: PictureMaker;
}

interface SheetOrder {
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

const identityOrder = (db: Database, id: CharacterId): SheetOrder => ({
  keep: (picture) => {
    mustFindCharacter(db, id);
    saveIdentity(db, id, picture);
  },
  prompt: sheetPrompt(mustFindCharacter(db, id)),
  references: [],
});

const outfitOrder = (db: Database, id: LookId): SheetOrder => {
  const { characterId, outfit } = mustFindLook(db, id);
  const character = mustFindCharacter(db, characterId);
  const drawnFrom = approvedIdentity(character);
  return {
    keep: (picture) => {
      mustFindLook(db, id);
      saveOutfit(db, id, { drawnFrom, picture });
    },
    prompt: sheetPrompt(character, outfit),
    references: [drawnFrom],
  };
};

/** Has Flow draw a sheet, which then waits for the user's approval. */
export const startSheet = async (
  { db, folder, pictures }: SheetTools,
  sheet: SheetId,
  /** What to do differently this time. */
  note?: string,
): Promise<Problem | { ok: true }> => {
  const { keep, prompt, references } =
    sheet.kind === "identity"
      ? identityOrder(db, sheet.characterId)
      : outfitOrder(db, sheet.lookId);
  const files = await Promise.all(references.map((picture) => readPicture(folder, picture)));
  return pictures.start({
    onSaved: keep,
    references: files,
    request: { prompt: withNote(prompt, note), shape: "16:9", size: "2k" },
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
    throw new Error("This picture was replaced. Look at the new one first");
  }
};
