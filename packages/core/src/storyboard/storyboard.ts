import { createHash, randomUUID } from "node:crypto";
import type { CharacterId, LookId } from "@packages/db/characters/character-id";
import { listStoryLooks } from "@packages/db/characters/look-query";
import { listCast } from "@packages/db/characters/query";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import {
  keepUsedIdentity,
  keepUsedPlace,
  keepUsedSheet,
  listUsedIdentities,
  listUsedSheets,
  replaceUsedIdentity,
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
import type { Subject } from "@packages/db/worlds/worlds";
import type { PictureFile } from "@packages/pictures/picture-file";
import { mustFindCharacter, mustFindLook } from "../characters/must-find-character";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { savePicture } from "../pictures/picture-files";
import {
  approvePlaceFirst,
  approvePlacePicture,
  keepPlaceDrawing,
  readPlaceState,
  type PlaceDrawing,
} from "../places/place-pictures";
import { REPLACED, toProblem } from "../problem";
import { mustFindStory } from "../stories/must-find-story";
import { checkChildWords } from "../worlds/child-safety";
import { mustFindWorld } from "../worlds/must-find-world";
import { subjectOf } from "../worlds/subject-of";
import type { World } from "../worlds/world";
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

/** Which sheet of a character: their own, or that of a look. */
interface PersonSheet {
  characterId: CharacterId;
  /** Null for the character in their own clothes. */
  lookId: LookId | null;
}

/** A character of the episode, with the sheet that its shots are drawn from. */
export interface StoryboardPerson extends PersonSheet {
  /** The user approved the sheet, so shots can be drawn from it. */
  isReady: boolean;
  name: string;
  /** A newer approved sheet of the library. The episode uses it only when the user says so. */
  newPicture: PictureName | null;
  picture: PictureName | null;
  /** The name, with that of the look if it is one. */
  title: string;
}

/** A sheet among the references of a shot. */
interface UsedSheet extends PersonSheet {
  picture: PictureName;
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
  /** A child is in it, so what the user adds to the prompt is checked too. */
  hasChild?: boolean;
  /** The character sheets among the references. */
  sheets: readonly UsedSheet[];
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
  subjects: ReadonlyMap<CharacterId, Subject>;
  world: World;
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
  const person = people.find(
    (candidate) => candidate.characterId === content.id && candidate.lookId === lookId,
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
    return `Approve the ${unready.lookId ? "outfit" : "identity"} sheet of ${unready.title} first`;
  }
  return place.isReady ? null : approvePlaceFirst(place.title);
};

interface ShotSource {
  croppable: boolean;
  number: number;
  place: StoryboardPlace;
  shot: SavedShot;
  time: string;
}

const shotDrawing = (
  words: readonly string[],
  prompt: string,
  sheets: ShotDrawing["sheets"],
  place: UsedPlace,
): ShotDrawing => {
  const references = [...sheets.map(({ picture }) => picture), place.picture];
  const key = keyOf(["shot", ...words], references);
  return { key, kind: "shot", place, prompt, references, sheets };
};

/** Said instead of thrown, so that the other pictures of the episode can still be read. */
export const unsafeWords = (prompt: string): string | null => {
  try {
    checkChildWords(prompt);
    return null;
  } catch (error) {
    return toProblem(error).problem;
  }
};

const shotItem = (
  context: Context,
  { croppable, number, place, shot, time }: ShotSource,
): DrawableItem => {
  const { item, used } = place;
  const people = shot.characters
    .map((person) => personOf(context, person))
    .filter((person) => person !== undefined);
  const sheets = people.flatMap(({ characterId, lookId, picture }) =>
    picture ? [{ characterId, lookId, picture }] : [],
  );
  const subjects = people.map(({ characterId }) => context.subjects.get(characterId) ?? "adult");
  const prompt = shotPrompt({
    croppable,
    names: people.map(({ name }) => name),
    picture: shot.picture,
    place: item.title,
    subjects,
    time,
    world: context.world,
  });
  const drawing =
    used && sheets.length === shot.characters.length
      ? shotDrawing([shot.picture, time], prompt, sheets, used)
      : null;
  const row = drawing ? context.saved.get(drawing.key) : undefined;
  const hasChild = subjects.includes("child");
  return {
    ...NOTHING_DRAWN,
    approvedAt: row?.approvedAt ?? null,
    description: shot.picture,
    drawing: drawing && { ...drawing, hasChild },
    id: shot.id,
    isReady: row !== undefined && row.approvedAt !== null,
    kind: "shot",
    picture: row?.picture ?? null,
    source: item.title,
    title: `Shot ${number}`,
    waitingFor: shotBlocker(context, people, item) ?? (hasChild ? unsafeWords(prompt) : null),
  };
};

/** The episode goes on with the sheet it used, also when the library has a newer one. */
const personWith = (
  who: Pick<StoryboardPerson, "characterId" | "lookId" | "name" | "title">,
  { approvedAt, picture }: { approvedAt: Date | null; picture: PictureName | null },
  used: PictureName | undefined,
): StoryboardPerson => ({
  ...who,
  isReady: used !== undefined || approvedAt !== null,
  newPicture: used !== undefined && approvedAt !== null && picture !== used ? picture : null,
  picture: used ?? picture,
});

/** Every character in the sheets that the script shows, or in their own while it shows none. */
const readPeople = (
  db: Database,
  episodeId: EpisodeId,
  script: Script | undefined,
): StoryboardPerson[] => {
  const { storyId } = mustFindEpisode(db, episodeId);
  const usedIdentities = listUsedIdentities(db, episodeId);
  const usedSheets = listUsedSheets(db, episodeId);
  const shown = script?.scenes.flatMap(({ shots }) => shots.flatMap((shot) => shot.characters));

  return listCast(db, episodeId).flatMap((character) => {
    const { id: characterId, name } = character;
    const pictures = shown?.filter(({ id }) => id === characterId) ?? [];
    const isShownAsIs = pictures.length === 0 || pictures.some(({ look }) => look === null);
    const own = { characterId, lookId: null, name, title: name };
    const inLooks = listStoryLooks(db, characterId, storyId)
      .filter((look) => script?.looks.some(({ lookId }) => lookId === look.id))
      .map((look) => {
        const who = { characterId, lookId: look.id, name, title: `${name} (${look.name})` };
        return personWith(who, look, usedSheets.get(look.id));
      });
    return isShownAsIs
      ? [personWith(own, character, usedIdentities.get(characterId)), ...inLooks]
      : inLooks;
  });
};

const reusedShotItem = (
  number: number,
  placeTitle: string,
  shot: SavedShot,
  source: DrawableItem,
): DrawableItem => ({
  ...NOTHING_DRAWN,
  approvedAt: source.approvedAt,
  description: shot.picture,
  drawing: null,
  id: shot.id,
  isReady: source.isReady,
  kind: "shot",
  picture: source.picture,
  source: placeTitle,
  title: `Shot ${String(number)}`,
  waitingFor: source.isReady ? null : `Approve ${source.title} first`,
});

const shotItems = (
  context: Context,
  scenes: readonly SavedScene[],
  places: readonly StoryboardPlace[],
): DrawableItem[] => {
  const entries = scenes.flatMap(({ place, shots, time }) =>
    shots.map((shot) => ({ place, shot, time })),
  );
  const reusedIds = new Set(
    entries.flatMap(({ shot }) => (shot.reuseShotId ? [shot.reuseShotId] : [])),
  );
  const byId = new Map<ShotId, DrawableItem>();
  const items: DrawableItem[] = [];
  for (const [index, { place, shot, time }] of entries.entries()) {
    const number = index + 1;
    const storyboardPlace = findStoryboardPlace(places, place);
    const source = shot.reuseShotId ? byId.get(shot.reuseShotId) : undefined;
    const item = source
      ? reusedShotItem(number, storyboardPlace.item.title, shot, source)
      : shotItem(context, {
          croppable: reusedIds.has(shot.id),
          number,
          place: storyboardPlace,
          shot,
          time,
        });
    byId.set(shot.id, item);
    items.push(item);
  }
  return items;
};

/** The places first, then the shots, which is also the order to draw them in. */
export const listDrawable = (db: Database, episodeId: EpisodeId): DrawableItem[] => {
  const script = findScript(db, episodeId);
  if (!script) {
    return [];
  }
  const { storyId } = mustFindEpisode(db, episodeId);
  const world = mustFindWorld(db, mustFindStory(db, storyId).world);
  const context = {
    db,
    isScriptApproved: script.approvedAt !== null,
    looks: script.looks,
    people: readPeople(db, episodeId, script),
    places: new Map(listEpisodePlaces(db, episodeId).map((place) => [place.id, place])),
    saved: new Map(listEpisodePictures(db, episodeId).map((row) => [row.key, row])),
    subjects: new Map(listCast(db, episodeId).map(({ id, kind }) => [id, subjectOf(world, kind)])),
    world,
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
  { place, sheets }: ShotDrawing,
): void => {
  for (const { characterId, lookId, picture } of sheets) {
    if (lookId) {
      keepUsedSheet(db, episodeId, lookId, picture);
    } else {
      keepUsedIdentity(db, episodeId, characterId, picture);
    }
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
 * Uses the newer sheet of a character or look, so its shots have to be drawn again. For the user's
 * click, or their agent through the MCP tool for it. Never a command.
 */
export const takeNewSheet = (
  db: Database,
  episodeId: EpisodeId,
  { characterId, lookId, picture }: UsedSheet,
): void => {
  mustFindEpisode(db, episodeId);
  const sheet = lookId ? mustFindLook(db, lookId) : mustFindCharacter(db, characterId);
  if (!sheet.approvedAt || sheet.picture !== picture) {
    throw new Error(REPLACED);
  }
  if (lookId) {
    replaceUsedSheet(db, episodeId, lookId, picture);
  } else {
    replaceUsedIdentity(db, episodeId, characterId, picture);
  }
};

/** One picture that the user looked at. */
export interface SeenPicture {
  itemId: StoryboardItemId;
  picture: PictureName;
}

/**
 * Uses the newer picture of a place, so its shots have to be drawn again. For the user's click, or
 * their agent through the MCP tool for it. Never a command.
 */
export const takeNewPlace = (
  db: Database,
  episodeId: EpisodeId,
  { itemId, picture }: SeenPicture,
): void => {
  mustFindEpisode(db, episodeId);
  const { drawing, newPicture } = mustFindItem(listDrawable(db, episodeId), itemId);
  if (drawing?.kind !== "place" || newPicture !== picture) {
    throw new Error(REPLACED);
  }
  replaceUsedPlace(db, episodeId, drawing.placeId, picture);
};

/**
 * Approves all of them, or none when one was replaced meanwhile. For the user's click, or their
 * agent through the MCP tool for it. Never a command.
 */
export const approvePictures = (
  db: Database,
  episodeId: EpisodeId,
  seen: readonly SeenPicture[],
): void => {
  mustFindEpisode(db, episodeId);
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
