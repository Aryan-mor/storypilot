import type { CharacterId } from "@packages/db/characters/character-id";
import type { SheetKind } from "@packages/db/characters/sheet-kinds";
import {
  approveSheet,
  deleteSheet,
  findSheet,
  saveSheet,
} from "@packages/db/characters/sheet-query";
import type { Database } from "@packages/db/database";
import type { PictureName } from "@packages/db/pictures/picture-name";
import type { PictureFile } from "@packages/protocol/files";
import { readPicture } from "../pictures/picture-files";
import type { PictureMaker } from "../pictures/picture-maker";
import { withNote } from "../pictures/with-note";
import type { Problem } from "../problem";
import { storyFlowTarget } from "../stories/flow-target";
import { mustFindCharacter } from "./must-find-character";
import { sheetPrompt } from "./sheet-prompt";

export interface SheetId {
  characterId: CharacterId;
  kind: SheetKind;
}

interface SheetTools {
  db: Database;
  /** Where the pictures are saved. */
  folder: string;
  pictures: PictureMaker;
}

const approvedIdentity = (db: Database, characterId: CharacterId): PictureName => {
  const identity = findSheet(db, characterId, "identity");
  if (!identity?.approvedAt) {
    throw new Error("Approve the identity sheet first");
  }
  return identity.picture;
};

const readReferences = async (
  { db, folder }: SheetTools,
  { characterId, kind }: SheetId,
): Promise<PictureFile[]> =>
  kind === "identity" ? [] : [await readPicture(folder, approvedIdentity(db, characterId))];

const keepSheet = (db: Database, { characterId, kind }: SheetId, picture: PictureName): void => {
  mustFindCharacter(db, characterId);
  saveSheet(db, characterId, kind, picture);
  if (kind === "identity") {
    // It shows the face of the old identity sheet.
    deleteSheet(db, characterId, "outfit");
  }
};

/** Has Flow draw a sheet, which then waits for the user's approval. */
export const startSheet = async (
  tools: SheetTools,
  sheet: SheetId,
  /** What to do differently this time. */
  note?: string,
): Promise<Problem | { ok: true }> => {
  const { db, pictures } = tools;
  const character = mustFindCharacter(db, sheet.characterId);
  const references = await readReferences(tools, sheet);
  return pictures.start({
    onSaved: (picture) => {
      keepSheet(db, sheet, picture);
    },
    references,
    request: {
      prompt: withNote(sheetPrompt(sheet.kind, character), note),
      shape: "16:9",
      size: "2k",
    },
    target: storyFlowTarget(db, character.storyId),
  });
};

/** Only for the user's own click. This must never become a command, because an agent could run it. */
export const approveCharacterSheet = (
  db: Database,
  { characterId, kind }: SheetId,
  picture: PictureName,
): void => {
  if (kind === "outfit") {
    approvedIdentity(db, characterId);
  }
  if (!approveSheet(db, characterId, kind, picture)) {
    throw new Error("This picture was replaced. Look at the new one first");
  }
};
