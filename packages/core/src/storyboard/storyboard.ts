import { createHash, randomUUID } from "node:crypto";
import type { CharacterId, LookId } from "@packages/db/characters/character-id";
import { listStoryLooks } from "@packages/db/characters/look-query";
import { listCast } from "@packages/db/characters/query";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import {
  keepUsedPlace,
  keepUsedSheet,
  listUsedSheets,
  replaceUsedPlace,
  replaceUsedSheet,
} from "@packages/db/episodes/query";
import type { PictureName } from "@packages/db/pictures/picture-name";
import type { PlaceId } from "@packages/db/places/place-id";
import { listEpisodePlaces, type EpisodePlace } from "@packages/db/places/query";
import {
  findPersonLook,
  findScript,
  type PersonContent,
  type SavedLook,
  type SavedPlace,
  type SavedScene,
  type SavedShot,
  type Script,
} from "@packages/db/scripts/query";
import type { ScriptPlaceId, ShotId } from "@packages/db/scripts/script-id";
import {
  approveEpisodePicture,
  listEpisodePictures,
  saveEpisodePicture,
} from "@packages/db/storyboard/query";
import type { EpisodePicture } from "@packages/db/storyboard/table";
import type { PictureFile } from "@packages/protocol/files";
import { mustFindLook } from "../characters/must-find-character";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { savePicture } from "../pictures/picture-files";
import {
  approvePlaceFirst,
  approvePlacePicture,
  keepPlaceDrawing,
  readPlaceState,
  type PlaceDrawing,
} from "../places/place-pictures";
import { REPLACED } from "../problem";
import { shotPrompt } from "./prompts";

export type StoryboardItemId = ScriptPlaceId | ShotId;
export const ITEM_KINDS = ["place", "shot"] as const;
export type StoryboardItemKind = (typeof ITEM_KINDS)[number];

/** The picture of one place or shot of a script. That of a place is the newest of the library. */
export interface StoryboardItem {
  approvedAt: Date | null;
  /** What the script says the picture shows. */
  description: string;
  id: StoryboardItemId;
  /** The picture of a changed place shows an older picture of the place before. */
  isOutdated: boolean;
  /** The user approved what the episode uses, which can be an older picture of a place. */
  isReady: boolean;
  kind: StoryboardItemKind;
  /** A newer approved picture of a place. The shots use it only when the user says so. */
  newPicture: PictureName | null;
  picture: PictureName | null;
  /** The place a shot is drawn in, or the place that a changed place is drawn from. */
  source: string | null;
  title: string;
  /** Why it cannot be drawn or approved yet. */
  waitingFor: string | null;
}

/** A character of the episode in one look, with the outfit sheet that its shots are drawn from. */
export interface StoryboardPerson {
  characterId: CharacterId;
  isFirstLook: boolean;
  /** The user approved the sheet, so shots can be drawn from it. */
  isReady: boolean;
  lookId: LookId;
  name: string;
  /** A newer approved sheet of the library. The episode uses it only when the user says so. */
  newPicture: PictureName | null;
  picture: PictureName | null;
  /** The name, with that of the look when it is not the first one. */
  title: string;
}

export interface Storyboard {
  people: StoryboardPerson[];
  places: StoryboardItem[];
  shots: StoryboardItem[];
}

/** What Flow gets for the picture of a shot. */
interface ShotDrawing {
  /** The same for as long as the picture would be drawn from the same words and references. */
  key: string;
  kind: "shot";
  /** The outfit sheets among the references. */
  looks: readonly { lookId: LookId; picture: PictureName }[];
  /** The place among the references. */
  place: UsedPlace;
  prompt: string;
  references: readonly PictureName[];
}

/** What a shot is drawn in. */
interface UsedPlace {
  picture: PictureName;
  placeId: PlaceId;
}

type Drawing = ShotDrawing | (PlaceDrawing & { kind: "place" });

export interface DrawableItem extends StoryboardItem {
  /** Missing while a reference picture is not there. */
  drawing: Drawing | null;
}

export const SCRIPT_FIRST = "Approve the script first";

const NOTHING_DRAWN = {
  approvedAt: null,
  drawing: null,
  isOutdated: false,
  newPicture: null,
  picture: null,
} as const;

interface StoryboardPlace {
  item: DrawableItem;
  /** Empty while there is no picture to draw a shot in. */
  used: UsedPlace | null;
}

interface Context {
  db: Database;
  isScriptApproved: boolean;
  looks: readonly SavedLook[];
  people: readonly StoryboardPerson[];
  places: ReadonlyMap<PlaceId, EpisodePlace>;
  saved: ReadonlyMap<string, EpisodePicture>;
}

// The words of the script and not the whole prompt, so better prompts keep the saved pictures.
export const keyOf = (words: readonly string[], references: readonly PictureName[]): string =>
  createHash("sha256")
    .update(JSON.stringify([words, references]))
    .digest("hex");

const readPlace = ({ db, places }: Context, saved: SavedPlace): StoryboardPlace => {
  const { changedFrom, description, id, name, placeId } = saved;
  const text = { description, id, kind: "place", source: changedFrom, title: name } as const;
  // A new place enters the library when the user approves the script.
  if (!placeId) {
    return {
      item: { ...text, ...NOTHING_DRAWN, isReady: false, waitingFor: SCRIPT_FIRST },
      used: null,
    };
  }
  const place = places.get(placeId);
  if (!place) {
    throw new Error("The script uses a place that is not in this episode");
  }
  const { approvedAt, picture, usedPicture } = place;
  const { drawing, isOutdated, waitingFor } = readPlaceState(db, place);
  const isNew = usedPicture !== null && approvedAt !== null && picture !== usedPicture;
  const shown = usedPicture ?? picture;
  return {
    item: {
      ...text,
      approvedAt,
      drawing: drawing && { ...drawing, kind: "place" },
      isOutdated,
      isReady: usedPicture !== null || approvedAt !== null,
      newPicture: isNew ? picture : null,
      picture,
      waitingFor,
    },
    used: shown && { picture: shown, placeId },
  };
};

const findStoryboardPlace = (places: readonly StoryboardPlace[], name: string): StoryboardPlace => {
  const place = places.find(({ item }) => item.title === name);
  if (!place) {
    throw new Error(`The script has no place "${name}"`);
  }
  return place;
};

/** Undefined for a new look, which enters the library when the user approves the script. */
const personOf = (
  { looks, people }: Context,
  content: PersonContent,
): StoryboardPerson | undefined => {
  const lookId = content.look === null ? null : findPersonLook(looks, content).lookId;
  if (content.look !== null && !lookId) {
    return undefined;
  }
  const person = people.find((candidate) =>
    lookId
      ? candidate.lookId === lookId
      : candidate.characterId === content.id && candidate.isFirstLook,
  );
  if (!person) {
    throw new Error("The script uses a character that is not in this episode");
  }
  return person;
};

const shotBlocker = (
  context: Context,
  people: readonly StoryboardPerson[],
  place: DrawableItem,
): string | null => {
  if (!context.isScriptApproved) {
    return SCRIPT_FIRST;
  }
  const unready = people.find(({ isReady }) => !isReady);
  if (unready) {
    return `Approve the outfit sheet of ${unready.title} first`;
  }
  return place.isReady ? null : approvePlaceFirst(place.title);
};

interface ShotSource {
  number: number;
  place: StoryboardPlace;
  shot: SavedShot;
  time: string;
}

const shotDrawing = (
  words: readonly string[],
  prompt: string,
  looks: ShotDrawing["looks"],
  place: UsedPlace,
): ShotDrawing => {
  const references = [...looks.map(({ picture }) => picture), place.picture];
  const key = keyOf(["shot", ...words], references);
  return { key, kind: "shot", looks, place, prompt, references };
};

const shotItem = (context: Context, { number, place, shot, time }: ShotSource): DrawableItem => {
  const { item, used } = place;
  const people = shot.characters
    .map((person) => personOf(context, person))
    .filter((person) => person !== undefined);
  const looks = people.flatMap(({ lookId, picture }) => (picture ? [{ lookId, picture }] : []));
  const prompt = shotPrompt({
    names: people.map(({ name }) => name),
    picture: shot.picture,
    place: item.title,
    time,
  });
  const drawing =
    used && looks.length === shot.characters.length
      ? shotDrawing([shot.picture, time], prompt, looks, used)
      : null;
  const row = drawing ? context.saved.get(drawing.key) : undefined;
  return {
    ...NOTHING_DRAWN,
    approvedAt: row?.approvedAt ?? null,
    description: shot.picture,
    drawing,
    id: shot.id,
    isReady: row !== undefined && row.approvedAt !== null,
    kind: "shot",
    picture: row?.picture ?? null,
    source: item.title,
    title: `Shot ${number}`,
    waitingFor: shotBlocker(context, people, item),
  };
};

/** Every character in the looks that the script shows, or in the first look while it shows none. */
const readPeople = (
  db: Database,
  episodeId: EpisodeId,
  script: Script | undefined,
): StoryboardPerson[] => {
  const { storyId } = mustFindEpisode(db, episodeId);
  const usedSheets = listUsedSheets(db, episodeId);
  const shown = script?.scenes.flatMap(({ shots }) => shots.flatMap((shot) => shot.characters));

  return listCast(db, episodeId).flatMap(({ id: characterId, name }) => {
    const pictures = shown?.filter(({ id }) => id === characterId) ?? [];
    const showsFirstLook = pictures.length === 0 || pictures.some(({ look }) => look === null);
    return listStoryLooks(db, characterId, storyId).flatMap((look, index) => {
      const isFirstLook = index === 0;
      const isShown = isFirstLook
        ? showsFirstLook
        : script?.looks.some(({ lookId }) => lookId === look.id);
      if (!isShown) {
        return [];
      }
      const used = usedSheets.get(look.id);
      const isNew = used !== undefined && look.approvedAt !== null && look.picture !== used;
      return [
        {
          characterId,
          isFirstLook,
          isReady: used !== undefined || look.approvedAt !== null,
          lookId: look.id,
          name,
          newPicture: isNew ? look.picture : null,
          picture: used ?? look.picture,
          title: isFirstLook ? name : `${name} (${look.name})`,
        },
      ];
    });
  });
};

const shotItems = (
  context: Context,
  scenes: readonly SavedScene[],
  places: readonly StoryboardPlace[],
): DrawableItem[] =>
  scenes
    .flatMap(({ place, shots, time }) => shots.map((shot) => ({ place, shot, time })))
    .map(({ place, shot, time }, index) =>
      shotItem(context, {
        number: index + 1,
        place: findStoryboardPlace(places, place),
        shot,
        time,
      }),
    );

/** The places first, then the shots, which is also the order to draw them in. */
export const listDrawable = (db: Database, episodeId: EpisodeId): DrawableItem[] => {
  const script = findScript(db, episodeId);
  if (!script) {
    return [];
  }
  const context = {
    db,
    isScriptApproved: script.approvedAt !== null,
    looks: script.looks,
    people: readPeople(db, episodeId, script),
    places: new Map(listEpisodePlaces(db, episodeId).map((place) => [place.id, place])),
    saved: new Map(listEpisodePictures(db, episodeId).map((row) => [row.key, row])),
  };
  const places = script.places.map((place) => readPlace(context, place));
  return [...places.map(({ item }) => item), ...shotItems(context, script.scenes, places)];
};

export const readStoryboard = (db: Database, episodeId: EpisodeId): Storyboard => {
  const items = listDrawable(db, episodeId).map(({ drawing: _drawing, ...item }) => item);
  return {
    people: readPeople(db, episodeId, findScript(db, episodeId)),
    places: items.filter(({ kind }) => kind === "place"),
    shots: items.filter(({ kind }) => kind === "shot"),
  };
};

export const mustFindItem = (
  items: readonly DrawableItem[],
  id: StoryboardItemId,
): DrawableItem => {
  const item = items.find((candidate) => candidate.id === id);
  if (!item) {
    throw new Error("The script has changed. Look at the new one first");
  }
  return item;
};

/** The episode goes on using what this shot was drawn from, also when the library gets newer pictures. */
export const keepReferences = (
  db: Database,
  episodeId: EpisodeId,
  { looks, place }: ShotDrawing,
): void => {
  for (const { lookId, picture } of looks) {
    keepUsedSheet(db, episodeId, lookId, picture);
  }
  keepUsedPlace(db, episodeId, place.placeId, place.picture);
};

export const keepDrawing = (
  db: Database,
  episodeId: EpisodeId,
  drawing: Drawing,
  picture: PictureName,
): void => {
  if (drawing.kind === "place") {
    keepPlaceDrawing(db, drawing, picture);
    return;
  }
  keepReferences(db, episodeId, drawing);
  saveEpisodePicture(db, episodeId, drawing.key, picture);
};

/** Takes the user's own picture of a place or shot, which then waits for approval like a drawn one. */
export const choosePicture = async (
  { db, folder }: { db: Database; folder: string },
  episodeId: EpisodeId,
  itemId: StoryboardItemId,
  file: PictureFile,
): Promise<{ ok: true }> => {
  const { drawing, waitingFor } = mustFindItem(listDrawable(db, episodeId), itemId);
  if (waitingFor || !drawing) {
    throw new Error(waitingFor ?? "This picture cannot be chosen yet");
  }
  const picture = await savePicture(folder, randomUUID(), file);
  // The episode can be deleted while the file is saved.
  mustFindEpisode(db, episodeId);
  keepDrawing(db, episodeId, drawing, picture);
  return { ok: true };
};

/**
 * Uses the newer outfit sheet of a look, so its shots have to be drawn again. Only for the user's
 * own click. This must never become a command, because an agent could run it.
 */
export const takeNewSheet = (
  db: Database,
  episodeId: EpisodeId,
  lookId: LookId,
  picture: PictureName,
): void => {
  const look = mustFindLook(db, lookId);
  if (!look.approvedAt || look.picture !== picture) {
    throw new Error(REPLACED);
  }
  replaceUsedSheet(db, episodeId, lookId, picture);
};

/** One picture that the user looked at. */
export interface SeenPicture {
  itemId: StoryboardItemId;
  picture: PictureName;
}

/**
 * Uses the newer picture of a place, so its shots have to be drawn again. Only for the user's own
 * click. This must never become a command, because an agent could run it.
 */
export const takeNewPlace = (
  db: Database,
  episodeId: EpisodeId,
  { itemId, picture }: SeenPicture,
): void => {
  const { drawing, newPicture } = mustFindItem(listDrawable(db, episodeId), itemId);
  if (drawing?.kind !== "place" || newPicture !== picture) {
    throw new Error(REPLACED);
  }
  replaceUsedPlace(db, episodeId, drawing.placeId, picture);
};

/**
 * Approves all of them, or none when one was replaced meanwhile. Only for the user's own click.
 * This must never become a command, because an agent could run it.
 */
export const approvePictures = (
  db: Database,
  episodeId: EpisodeId,
  seen: readonly SeenPicture[],
): void => {
  const items = listDrawable(db, episodeId);
  db.transaction(() => {
    for (const { itemId, picture } of seen) {
      const { drawing, picture: newest, waitingFor } = mustFindItem(items, itemId);
      if (waitingFor) {
        throw new Error(waitingFor);
      }
      if (!drawing || newest !== picture) {
        throw new Error(REPLACED);
      }
      if (drawing.kind === "place") {
        approvePlacePicture(db, drawing.placeId, picture);
      } else {
        approveEpisodePicture(db, episodeId, drawing.key, picture);
      }
    }
  });
};
