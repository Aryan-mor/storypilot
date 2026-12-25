import { and, asc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import type { CharacterId, LookId } from "../characters/character-id";
import { looks } from "../characters/table";
import type { Database } from "../database";
import type { EpisodeId } from "../episodes/episode-id";
import type { PlaceId } from "../places/place-id";
import { listPlaces } from "../places/query";
import type { Motion } from "./motions";
import {
  sceneIdSchema,
  scriptIdSchema,
  scriptLookIdSchema,
  scriptPlaceIdSchema,
  shotIdSchema,
  type SceneId,
  type ScriptId,
  type ScriptLookId,
  type ScriptPlaceId,
  type ShotId,
} from "./script-id";
import {
  scriptLooks,
  scriptPlaces,
  scripts,
  scriptScenes,
  scriptShots,
  shotCharacters,
  shotLines,
} from "./table";

export interface LineContent {
  /** Empty for the narrator. */
  speaker: CharacterId | null;
  style: string;
  text: string;
}

export interface PersonContent {
  id: CharacterId;
  /** The name of one of the looks of the script. Empty for the first look of the character. */
  look: string | null;
}

export interface ShotContent {
  characters: readonly PersonContent[];
  lines: readonly LineContent[];
  motion: Motion;
  picture: string;
}

interface SceneContent<Shot> {
  /** The name of one of the places. */
  place: string;
  shots: readonly Shot[];
  time: string;
}

interface PlaceContent {
  /** The name of the place that this one shows after something changed there. */
  changedFrom?: string | null | undefined;
  description: string;
  name: string;
  /** The place in the library. Empty for a new one, until the user approves the script. */
  placeId?: PlaceId | null | undefined;
}

interface LookContent {
  characterId: CharacterId;
  /** The look in the library. Empty for a new one, until the user approves the script. */
  lookId?: LookId | null | undefined;
  name: string;
  outfit: string;
}

interface Content<Place, Look, Scene> {
  hook: string;
  /** The looks besides the first one of each character. */
  looks: readonly Look[];
  options: readonly string[];
  places: readonly Place[];
  question: string;
  scenes: readonly Scene[];
}

export type ScriptContent = Content<PlaceContent, LookContent, SceneContent<ShotContent>>;

export type SavedShot = ShotContent & { id: ShotId };
export type SavedScene = SceneContent<SavedShot> & { id: SceneId };
export type SavedPlace = PlaceContent & {
  changedFrom: string | null;
  id: ScriptPlaceId;
  placeId: PlaceId | null;
};

export type SavedLook = LookContent & { id: ScriptLookId; lookId: LookId | null };

export interface Script extends Content<SavedPlace, SavedLook, SavedScene> {
  approvedAt: Date | null;
  id: ScriptId;
}

const placeIdOf = (
  places: readonly Pick<SavedPlace, "id" | "name">[],
  name: string,
): ScriptPlaceId => {
  const place = places.find((candidate) => candidate.name === name);
  if (!place) {
    throw new Error(`The script has no place "${name}"`);
  }
  return place.id;
};

export const findPersonLook = <Look extends Pick<SavedLook, "characterId" | "name">>(
  looks: readonly Look[],
  { id, look: name }: PersonContent,
): Look => {
  const look = looks.find((candidate) => candidate.characterId === id && candidate.name === name);
  if (!look) {
    throw new Error(`The script has no look "${name}"`);
  }
  return look;
};

/** Replaces the script of an episode. The new version is not approved yet. */
export const saveScript = (db: Database, episodeId: EpisodeId, content: ScriptContent): void => {
  const { hook, options, question } = content;
  const scriptId = scriptIdSchema.parse(randomUUID());
  const places = content.places.map((place) => ({
    ...place,
    id: scriptPlaceIdSchema.parse(randomUUID()),
  }));
  const ownLooks = content.looks.map((look) => ({
    ...look,
    id: scriptLookIdSchema.parse(randomUUID()),
  }));

  db.transaction((tx) => {
    tx.delete(scripts).where(eq(scripts.episodeId, episodeId)).run();
    tx.insert(scripts)
      .values({
        createdAt: new Date(),
        episodeId,
        hook,
        id: scriptId,
        options: [...options],
        question,
      })
      .run();
    for (const [position, { changedFrom, description, id, name, placeId }] of places.entries()) {
      tx.insert(scriptPlaces)
        .values({ changedFrom, description, id, name, placeId, position, scriptId })
        .run();
    }
    for (const [position, { characterId, id, lookId, name, outfit }] of ownLooks.entries()) {
      tx.insert(scriptLooks)
        .values({ characterId, id, lookId, name, outfit, position, scriptId })
        .run();
    }
    for (const [scenePosition, { place, shots, time }] of content.scenes.entries()) {
      const sceneId = sceneIdSchema.parse(randomUUID());
      const placeId = placeIdOf(places, place);
      tx.insert(scriptScenes)
        .values({ id: sceneId, placeId, position: scenePosition, scriptId, time })
        .run();
      for (const [shotPosition, { characters, lines, motion, picture }] of shots.entries()) {
        const shotId = shotIdSchema.parse(randomUUID());
        tx.insert(scriptShots)
          .values({ id: shotId, motion, picture, position: shotPosition, sceneId })
          .run();
        for (const [position, person] of characters.entries()) {
          const lookId = person.look === null ? null : findPersonLook(ownLooks, person).id;
          tx.insert(shotCharacters)
            .values({ characterId: person.id, lookId, position, shotId })
            .run();
        }
        for (const [position, { speaker, style, text }] of lines.entries()) {
          tx.insert(shotLines).values({ position, shotId, speakerId: speaker, style, text }).run();
        }
      }
    }
  });
};

const listShots = (
  db: Database,
  sceneIds: SceneId[],
  savedLooks: readonly SavedLook[],
): (SavedShot & { sceneId: SceneId })[] => {
  const lookNames = new Map(savedLooks.map(({ id, name }) => [id, name]));
  const shots = db
    .select()
    .from(scriptShots)
    .where(inArray(scriptShots.sceneId, sceneIds))
    .orderBy(asc(scriptShots.position))
    .all();
  const shotIds = shots.map(({ id }) => id);
  const people = db
    .select()
    .from(shotCharacters)
    .where(inArray(shotCharacters.shotId, shotIds))
    .orderBy(asc(shotCharacters.position))
    .all();
  const lines = db
    .select()
    .from(shotLines)
    .where(inArray(shotLines.shotId, shotIds))
    .orderBy(asc(shotLines.position))
    .all();
  return shots.map(({ id, motion, picture, sceneId }) => ({
    characters: people
      .filter(({ shotId }) => shotId === id)
      .map(({ characterId, lookId }) => ({
        id: characterId,
        look: (lookId && lookNames.get(lookId)) ?? null,
      })),
    id,
    lines: lines
      .filter(({ shotId }) => shotId === id)
      .map(({ speakerId, style, text }) => ({ speaker: speakerId, style, text })),
    motion,
    picture,
    sceneId,
  }));
};

/** A place of the library shows its words of now, because the user can change them there. */
const listScriptPlaces = (db: Database, scriptId: ScriptId): SavedPlace[] => {
  const library = new Map(listPlaces(db).map((place) => [place.id, place]));
  const rows = db
    .select()
    .from(scriptPlaces)
    .where(eq(scriptPlaces.scriptId, scriptId))
    .orderBy(asc(scriptPlaces.position))
    .all()
    .map((row) => ({ ...row, saved: row.placeId ? library.get(row.placeId) : undefined }));

  /** The place before can have another name by now. */
  const nameNow = (name: string | null): string | null =>
    rows.find((row) => row.name === name)?.saved?.name ?? name;

  return rows.map(({ changedFrom, description, id, name, placeId, saved }) =>
    saved
      ? {
          changedFrom: (saved.changedFromId && library.get(saved.changedFromId)?.name) ?? null,
          description: saved.description,
          id,
          name: saved.name,
          placeId,
        }
      : { changedFrom: nameNow(changedFrom), description, id, name, placeId },
  );
};

/** Like a place, a look of the library shows its words of now. */
const listScriptLooks = (db: Database, scriptId: ScriptId): SavedLook[] =>
  db
    .select({ row: scriptLooks, saved: looks })
    .from(scriptLooks)
    .leftJoin(looks, eq(looks.id, scriptLooks.lookId))
    .where(eq(scriptLooks.scriptId, scriptId))
    .orderBy(asc(scriptLooks.position))
    .all()
    .map(({ row: { characterId, id, lookId, name, outfit }, saved }) => ({
      characterId,
      id,
      lookId,
      name: saved?.name ?? name,
      outfit: saved?.outfit ?? outfit,
    }));

const listScenes = (
  db: Database,
  scriptId: ScriptId,
  places: readonly SavedPlace[],
  savedLooks: readonly SavedLook[],
): SavedScene[] => {
  const names = new Map(places.map(({ id, name }) => [id, name]));
  const scenes = db
    .select()
    .from(scriptScenes)
    .where(eq(scriptScenes.scriptId, scriptId))
    .orderBy(asc(scriptScenes.position))
    .all();
  const shots = listShots(
    db,
    scenes.map(({ id }) => id),
    savedLooks,
  );
  return scenes.map(({ id, placeId, time }) => ({
    id,
    place: names.get(placeId) ?? "",
    shots: shots
      .filter(({ sceneId }) => sceneId === id)
      .map(({ sceneId: _sceneId, ...shot }) => shot),
    time,
  }));
};

export const findScript = (db: Database, episodeId: EpisodeId): Script | undefined => {
  const script = db.select().from(scripts).where(eq(scripts.episodeId, episodeId)).get();
  if (!script) {
    return undefined;
  }
  const { approvedAt, hook, id, options, question } = script;
  const places = listScriptPlaces(db, id);
  const savedLooks = listScriptLooks(db, id);
  return {
    approvedAt,
    hook,
    id,
    looks: savedLooks,
    options,
    places,
    question,
    scenes: listScenes(db, id, places, savedLooks),
  };
};

/** False when the episode now has another version than the one that was approved. */
export const approveScript = (db: Database, episodeId: EpisodeId, id: ScriptId): boolean =>
  db
    .update(scripts)
    .set({ approvedAt: new Date() })
    .where(and(eq(scripts.id, id), eq(scripts.episodeId, episodeId)))
    .returning()
    .all().length > 0;

/** Whether a script shows the character or lets it speak. */
export const isInScript = (db: Database, id: CharacterId): boolean =>
  db.select().from(shotCharacters).where(eq(shotCharacters.characterId, id)).get() !== undefined ||
  db.select().from(shotLines).where(eq(shotLines.speakerId, id)).get() !== undefined;

export const isPlaceInScript = (db: Database, id: PlaceId): boolean =>
  db.select().from(scriptPlaces).where(eq(scriptPlaces.placeId, id)).get() !== undefined;

export const isLookInScript = (db: Database, id: LookId): boolean =>
  db.select().from(scriptLooks).where(eq(scriptLooks.lookId, id)).get() !== undefined;

/** The proposal is in the library now. */
export const linkScriptLook = (db: Database, id: ScriptLookId, lookId: LookId): void => {
  db.update(scriptLooks).set({ lookId }).where(eq(scriptLooks.id, id)).run();
};

/** The proposal is in the library now. */
export const linkScriptPlace = (db: Database, id: ScriptPlaceId, placeId: PlaceId): void => {
  db.update(scriptPlaces).set({ placeId }).where(eq(scriptPlaces.id, id)).run();
};

/** The episodes with an approved script that still has places outside of the library. */
export const listEpisodesWithProposals = (db: Database): EpisodeId[] =>
  db
    .selectDistinct({ episodeId: scripts.episodeId })
    .from(scripts)
    .innerJoin(scriptPlaces, eq(scriptPlaces.scriptId, scripts.id))
    .where(and(isNotNull(scripts.approvedAt), isNull(scriptPlaces.placeId)))
    .all()
    .map(({ episodeId }) => episodeId);
