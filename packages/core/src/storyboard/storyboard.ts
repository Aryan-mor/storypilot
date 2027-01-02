import { randomUUID } from "node:crypto";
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
import { listEpisodePlaces } from "@packages/db/places/query";
import {
  findScript,
  type SavedPlace,
  type SavedScene,
  type SavedShot,
  type Script,
} from "@packages/db/scripts/query";
import type { SceneId, ShotId } from "@packages/db/scripts/script-id";
import {
  approveEpisodePicture,
  listEpisodePictures,
  saveEpisodePicture,
} from "@packages/db/storyboard/query";
import type { PictureFile } from "@packages/pictures/picture-file";
import { mustFindCharacter, mustFindLook } from "../characters/must-find-character";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { savePicture } from "../pictures/picture-files";
import { approvePlacePicture, keepPlaceDrawing, readPlaceState } from "../places/place-pictures";
import { REPLACED } from "../problem";
import { mustFindStory } from "../stories/must-find-story";
import { mustFindWorld } from "../worlds/must-find-world";
import { subjectOf } from "../worlds/subject-of";
import {
  episodeDrawing,
  factsOf,
  ITEM_KINDS,
  keyOf,
  NOTHING_DRAWN,
  personOf,
  pictureBlocker,
  savedState,
  SCRIPT_FIRST,
  sheetsOf,
  unsafeWords,
  type Context,
  type DrawableItem,
  type Drawing,
  type EpisodeDrawing,
  type StoryboardItem,
  type StoryboardItemId,
  type StoryboardItemKind,
  type StoryboardPerson,
  type StoryboardPlace,
  type UsedSheet,
} from "./drawable";
import { shotPrompt } from "./prompts";
import {
  backgroundPeople,
  hasMainPicture,
  lockOf,
  mainPeople,
  readMainPicture,
  type MainPicture,
} from "./scene-pictures";

export { ITEM_KINDS, keyOf, SCRIPT_FIRST, unsafeWords };
export type {
  DrawableItem,
  StoryboardItem,
  StoryboardItemId,
  StoryboardItemKind,
  StoryboardPerson,
};

export interface Storyboard {
  people: StoryboardPerson[];
  places: StoryboardItem[];
  /** Only the scenes that have a main picture. */
  scenes: StoryboardItem[];
  shots: StoryboardItem[];
}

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
      drawWaitingFor: null,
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

interface ShotSource {
  croppable: boolean;
  /** Missing for a shot that is not locked to a main picture. */
  main: MainPicture | undefined;
  number: number;
  place: StoryboardPlace;
  shot: SavedShot;
  time: string;
}

/** Why a locked shot cannot be drawn. It does not touch the picture that the shot already has. */
const lockBlocker = (main: MainPicture, hasChild: boolean, prompt: string): string | null => {
  if (!main.item.isReady) {
    return `Approve the main picture of scene ${String(main.number)} first`;
  }
  return hasChild ? unsafeWords(prompt) : null;
};

const shotItem = (
  context: Context,
  { croppable, main, number, place, shot, time }: ShotSource,
): DrawableItem => {
  const { item, used } = place;
  const people = shot.characters
    .map((person) => personOf(context, person))
    .filter((person) => person !== undefined);
  const sheets = sheetsOf(people);
  const subjects = people.map(({ characterId }) => factsOf(context, characterId).subject);
  const words = {
    croppable,
    names: people.map(({ name }) => name),
    picture: shot.picture,
    place: item.title,
    subjects,
    time,
    world: context.world,
  };
  // The words without the lock decide approval, so that positions never take one away.
  const plain = shotPrompt(words);
  const shown = new Set(shot.characters.map(({ id }) => id));
  const background = main ? backgroundPeople(main, shot.characters) : [];
  const prompt = main
    ? shotPrompt({
        ...words,
        lock: {
          background: background.map(({ name }) => name),
          positions: main.positions.map((position) => ({
            ...position,
            isShown: shown.has(position.characterId),
          })),
        },
      })
    : plain;
  const hasChild = subjects.includes("child");
  // The main picture shows everybody of the scene, so a child there is sent along.
  const sendsChild = hasChild || (main?.hasChild ?? false);
  const drawing =
    used && sheets.length === shot.characters.length
      ? episodeDrawing({
          background: sheetsOf(background),
          hasChild: sendsChild,
          kind: "shot",
          place: used,
          prompt,
          sent: main?.item.picture ?? undefined,
          sheets,
          words: [shot.picture, time],
        })
      : null;
  return {
    ...NOTHING_DRAWN,
    ...savedState(context, drawing),
    description: shot.picture,
    drawWaitingFor: main ? lockBlocker(main, sendsChild, prompt) : null,
    id: shot.id,
    kind: "shot",
    source: item.title,
    title: `Shot ${number}`,
    waitingFor: pictureBlocker(context, people, item) ?? (hasChild ? unsafeWords(plain) : null),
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
export const readPeople = (
  db: Database,
  episodeId: EpisodeId,
  script: Script | undefined,
): StoryboardPerson[] => {
  const { storyId } = mustFindEpisode(db, episodeId);
  const usedIdentities = listUsedIdentities(db, episodeId);
  const usedSheets = listUsedSheets(db, episodeId);
  const shown = script?.scenes.flatMap((scene) => [
    ...scene.shots.flatMap((shot) => shot.characters),
    ...(hasMainPicture(scene) ? mainPeople(scene) : []),
  ]);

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
  mains: ReadonlyMap<SceneId, MainPicture>,
): DrawableItem[] => {
  const entries = scenes.flatMap(({ id, place, shots, time }) =>
    shots.map((shot) => ({ place, sceneId: id, shot, time })),
  );
  const reusedIds = new Set(
    entries.flatMap(({ shot }) => (shot.reuseShotId ? [shot.reuseShotId] : [])),
  );
  const byId = new Map<ShotId, DrawableItem>();
  const items: DrawableItem[] = [];
  for (const [index, { place, sceneId, shot, time }] of entries.entries()) {
    const number = index + 1;
    const storyboardPlace = findStoryboardPlace(places, place);
    const source = shot.reuseShotId ? byId.get(shot.reuseShotId) : undefined;
    const item = source
      ? reusedShotItem(number, storyboardPlace.item.title, shot, source)
      : shotItem(context, {
          croppable: reusedIds.has(shot.id),
          main: lockOf(mains.get(sceneId), shot),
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

const readMainPictures = (
  context: Context,
  scenes: readonly SavedScene[],
  places: readonly StoryboardPlace[],
): ReadonlyMap<SceneId, MainPicture> =>
  new Map(
    [...scenes.entries()]
      .filter(([, scene]) => hasMainPicture(scene))
      .map(([index, scene]) => {
        const place = findStoryboardPlace(places, scene.place);
        return [scene.id, readMainPicture(context, { number: index + 1, place, scene })];
      }),
  );

/** The places first, then the main pictures, then the shots, which is also the order to draw them in. */
export const listDrawable = (db: Database, episodeId: EpisodeId): DrawableItem[] => {
  const script = findScript(db, episodeId);
  if (!script) {
    return [];
  }
  const { storyId } = mustFindEpisode(db, episodeId);
  const world = mustFindWorld(db, mustFindStory(db, storyId).world);
  const context = {
    cast: new Map(
      listCast(db, episodeId).map(({ id, kind, name }) => [
        id,
        { name, subject: subjectOf(world, kind) },
      ]),
    ),
    db,
    isScriptApproved: script.approvedAt !== null,
    looks: script.looks,
    people: readPeople(db, episodeId, script),
    places: new Map(listEpisodePlaces(db, episodeId).map((place) => [place.id, place])),
    saved: new Map(listEpisodePictures(db, episodeId).map((row) => [row.key, row])),
    world,
  };
  const places = script.places.map((place) => readPlace(context, place));
  const mains = readMainPictures(context, script.scenes, places);
  return [
    ...places.map(({ item }) => item),
    ...[...mains.values()].map(({ item }) => item),
    ...shotItems(context, script.scenes, places, mains),
  ];
};

export const readStoryboard = (db: Database, episodeId: EpisodeId): Storyboard => {
  const items = listDrawable(db, episodeId).map(({ drawing: _drawing, ...item }) => item);
  return {
    people: readPeople(db, episodeId, findScript(db, episodeId)),
    places: items.filter(({ kind }) => kind === "place"),
    scenes: items.filter(({ kind }) => kind === "scene"),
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
  { place, sheets }: EpisodeDrawing,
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
