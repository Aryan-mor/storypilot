import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Database } from "@packages/db/database";
import { pictureNameSchema, type PictureName } from "@packages/db/pictures/picture-name";
import { setKindPicture } from "@packages/db/worlds/query";
import type { OwnWorld } from "@packages/db/worlds/table";
import type { OwnKindId } from "@packages/db/worlds/world-id";
import type { PictureFile } from "@packages/protocol/files";
import type { ClothesFiles } from "../characters/sheets";
import type { CoreContext } from "../define-command";
import { libraryFlowTarget } from "../library/library-flow-target";
import { oneLine } from "../pictures/one-line";
import { savePicture } from "../pictures/picture-files";
import type { PictureMaker } from "../pictures/picture-maker";
import { withNote } from "../pictures/with-note";
import type { Problem } from "../problem";
import { mustFindKind, mustFindOwnWorld } from "./must-find-world";
import { phrase } from "./own-world";
import { withdrawKind } from "./withdraw";

const keep = (db: Database, id: OwnKindId, picture: PictureName): void => {
  mustFindKind(db, id);
  // Its sheets show the outfit of the old picture.
  withdrawKind(db, id);
  setKindPicture(db, id, picture);
};

/** Lets a copy of a world of the app have outfit pictures of its own. */
export const outfitCopier =
  (folder: string, clothes: ClothesFiles): NonNullable<CoreContext["copyOutfit"]> =>
  (world, kind) => {
    const file = clothes[world][kind];
    if (!file) {
      return undefined;
    }
    const name = pictureNameSchema.parse(`${randomUUID()}.jpg`);
    mkdirSync(folder, { recursive: true });
    // Read and written, because a file inside the packaged app cannot be copied everywhere.
    writeFileSync(path.join(folder, name), readFileSync(file));
    return name;
  };

/** Takes the user's own picture as the outfit of a kind. */
export const chooseOutfit = async (
  { db, folder }: { db: Database; folder: string },
  id: OwnKindId,
  file: PictureFile,
): Promise<{ ok: true }> => {
  mustFindKind(db, id);
  keep(db, id, await savePicture(folder, randomUUID(), file));
  return { ok: true };
};

export const outfitPrompt = ({ medium, style }: OwnWorld, clothes: string): string =>
  oneLine([
    `Costume reference picture, front view: ${phrase(clothes)}.`,
    `${phrase(style)}.`,
    "Only the clothes, shaped as if worn: no person, no body parts, no mannequin.",
    "Plain light-gray background.",
    medium === "drawing" ? "A drawing, not a photograph." : "A photograph, not a drawing.",
    "No text, labels or watermarks.",
  ]);

/** Has the outfit picture of a kind drawn from its words. */
export const drawOutfit = (
  { db, pictures }: { db: Database; pictures: PictureMaker },
  id: OwnKindId,
  note?: string,
): Problem | { ok: true } => {
  const { clothes, worldId } = mustFindKind(db, id);
  return pictures.start({
    onSaved: (picture) => {
      keep(db, id, picture);
    },
    references: [],
    request: {
      prompt: withNote(outfitPrompt(mustFindOwnWorld(db, worldId), clothes), note),
      shape: "9:16",
      size: "1k",
    },
    target: libraryFlowTarget(db),
  });
};
