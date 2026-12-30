import { randomUUID } from "node:crypto";
import type { Database } from "@packages/db/database";
import type { PictureName } from "@packages/db/pictures/picture-name";
import type { PlaceId } from "@packages/db/places/place-id";
import { approvePlace, savePlacePicture } from "@packages/db/places/query";
import type { Place } from "@packages/db/places/table";
import type { PictureFile } from "@packages/pictures/picture-file";
import { libraryPictureProject } from "../library/library-picture-project";
import { readPicture, savePicture } from "../pictures/picture-files";
import type { PictureMaker } from "../pictures/picture-maker";
import { withNote } from "../pictures/with-note";
import { REPLACED, type Problem } from "../problem";
import { mustFindWorld } from "../worlds/must-find-world";
import { mustFindPlace } from "./must-find-place";
import { changedPlacePrompt, placePrompt } from "./place-prompt";

/** What the picture of a place is made from. */
export interface PlaceDrawing {
  /** The picture of the place before, for a place that changed. */
  drawnFrom: PictureName | null;
  placeId: PlaceId;
  prompt: string;
  references: readonly PictureName[];
}

interface PlaceState {
  /** The name of the place before, for a place that changed. */
  changedFrom: string | null;
  /** Missing while the place before has no picture. */
  drawing: PlaceDrawing | null;
  /** The picture shows an older picture of the place before. */
  isOutdated: boolean;
  /** Why it cannot be drawn or approved yet. */
  waitingFor: string | null;
}

export const approvePlaceFirst = (name: string): string =>
  `Approve the picture of the place "${name}" first`;

export const readPlaceState = (db: Database, place: Place): PlaceState => {
  const { changedFromId, drawnFrom, id, picture } = place;
  if (!changedFromId) {
    return {
      changedFrom: null,
      drawing: {
        drawnFrom: null,
        placeId: id,
        prompt: placePrompt(mustFindWorld(db, place.world), place),
        references: [],
      },
      isOutdated: false,
      waitingFor: null,
    };
  }
  const before = mustFindPlace(db, changedFromId);
  return {
    changedFrom: before.name,
    drawing: before.picture && {
      drawnFrom: before.picture,
      placeId: id,
      prompt: changedPlacePrompt(mustFindWorld(db, place.world), place),
      references: [before.picture],
    },
    isOutdated: picture !== null && drawnFrom !== before.picture,
    waitingFor: before.approvedAt ? null : approvePlaceFirst(before.name),
  };
};

export const keepPlaceDrawing = (
  db: Database,
  { drawnFrom, placeId }: PlaceDrawing,
  picture: PictureName,
): void => {
  mustFindPlace(db, placeId);
  savePlacePicture(db, placeId, { drawnFrom, picture });
};

interface PlaceTools {
  db: Database;
  /** Where the pictures are saved. */
  folder: string;
  pictures: PictureMaker;
}

const mustBeDrawable = (db: Database, id: PlaceId): PlaceDrawing => {
  const { drawing, waitingFor } = readPlaceState(db, mustFindPlace(db, id));
  if (waitingFor || !drawing) {
    throw new Error(waitingFor ?? "The place before has no picture yet");
  }
  return drawing;
};

/** Takes the user's own picture of a place, which then waits for approval like a drawn one. */
export const choosePlacePicture = async (
  { db, folder }: Omit<PlaceTools, "pictures">,
  id: PlaceId,
  file: PictureFile,
): Promise<{ ok: true }> => {
  const drawing = mustBeDrawable(db, id);
  keepPlaceDrawing(db, drawing, await savePicture(folder, randomUUID(), file));
  return { ok: true };
};

/** Has the picture of a place drawn, which then waits for the user's approval. */
export const startPlacePicture = async (
  { db, folder, pictures }: PlaceTools,
  id: PlaceId,
  /** What to do differently this time. */
  note?: string,
): Promise<Problem | { ok: true }> => {
  const drawing = mustBeDrawable(db, id);
  const references = await Promise.all(
    drawing.references.map((picture) => readPicture(folder, picture)),
  );
  return pictures.start({
    onSaved: (picture) => {
      keepPlaceDrawing(db, drawing, picture);
    },
    references,
    request: { prompt: withNote(drawing.prompt, note), shape: "9:16", size: "2k" },
    target: libraryPictureProject(db),
  });
};

/** For the user's click, or their agent through the MCP tool for it. Never a command. */
export const approvePlacePicture = (db: Database, id: PlaceId, picture: PictureName): void => {
  const { changedFrom, isOutdated, waitingFor } = readPlaceState(db, mustFindPlace(db, id));
  if (waitingFor) {
    throw new Error(waitingFor);
  }
  if (isOutdated) {
    throw new Error(
      `This was drawn from an older picture of "${changedFrom}". Make it again first`,
    );
  }
  if (!approvePlace(db, id, picture)) {
    throw new Error(REPLACED);
  }
};
