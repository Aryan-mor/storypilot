import { and, asc, eq, inArray } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import type { CharacterId } from "../characters/character-id";
import type { Database } from "../database";
import type { EpisodeId } from "../episodes/episode-id";
import type { Motion } from "./motions";
import {
  placeIdSchema,
  sceneIdSchema,
  scriptIdSchema,
  shotIdSchema,
  type PlaceId,
  type SceneId,
  type ScriptId,
  type ShotId,
} from "./script-id";
import {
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

export interface ShotContent {
  characters: readonly CharacterId[];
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
  /** The name of an earlier place that this one shows after something changed there. */
  changedFrom?: string | null | undefined;
  description: string;
  name: string;
}

interface Content<Place, Scene> {
  hook: string;
  options: readonly string[];
  places: readonly Place[];
  question: string;
  scenes: readonly Scene[];
}

export type ScriptContent = Content<PlaceContent, SceneContent<ShotContent>>;

export type SavedShot = ShotContent & { id: ShotId };
export type SavedScene = SceneContent<SavedShot> & { id: SceneId };
export type SavedPlace = PlaceContent & { changedFrom: string | null; id: PlaceId };

export interface Script extends Content<SavedPlace, SavedScene> {
  approvedAt: Date | null;
  id: ScriptId;
}

const placeIdOf = (places: readonly Omit<SavedPlace, "changedFrom">[], name: string): PlaceId => {
  const place = places.find((candidate) => candidate.name === name);
  if (!place) {
    throw new Error(`The script has no place "${name}"`);
  }
  return place.id;
};

/** Replaces the script of an episode. The new version is not approved yet. */
export const saveScript = (db: Database, episodeId: EpisodeId, content: ScriptContent): void => {
  const { hook, options, question } = content;
  const scriptId = scriptIdSchema.parse(randomUUID());
  const places = content.places.map((place) => ({
    ...place,
    id: placeIdSchema.parse(randomUUID()),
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
    for (const [position, { changedFrom, description, id, name }] of places.entries()) {
      tx.insert(scriptPlaces)
        .values({ changedFrom, description, id, name, position, scriptId })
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
        for (const [position, characterId] of characters.entries()) {
          tx.insert(shotCharacters).values({ characterId, position, shotId }).run();
        }
        for (const [position, { speaker, style, text }] of lines.entries()) {
          tx.insert(shotLines).values({ position, shotId, speakerId: speaker, style, text }).run();
        }
      }
    }
  });
};

const listShots = (db: Database, sceneIds: SceneId[]): (SavedShot & { sceneId: SceneId })[] => {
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
    characters: people.filter(({ shotId }) => shotId === id).map(({ characterId }) => characterId),
    id,
    lines: lines
      .filter(({ shotId }) => shotId === id)
      .map(({ speakerId, style, text }) => ({ speaker: speakerId, style, text })),
    motion,
    picture,
    sceneId,
  }));
};

const listPlaces = (db: Database, scriptId: ScriptId): SavedPlace[] =>
  db
    .select({
      changedFrom: scriptPlaces.changedFrom,
      description: scriptPlaces.description,
      id: scriptPlaces.id,
      name: scriptPlaces.name,
    })
    .from(scriptPlaces)
    .where(eq(scriptPlaces.scriptId, scriptId))
    .orderBy(asc(scriptPlaces.position))
    .all();

const listScenes = (db: Database, scriptId: ScriptId): SavedScene[] => {
  const scenes = db
    .select({ id: scriptScenes.id, place: scriptPlaces.name, time: scriptScenes.time })
    .from(scriptScenes)
    .innerJoin(scriptPlaces, eq(scriptScenes.placeId, scriptPlaces.id))
    .where(eq(scriptScenes.scriptId, scriptId))
    .orderBy(asc(scriptScenes.position))
    .all();
  const shots = listShots(
    db,
    scenes.map(({ id }) => id),
  );
  return scenes.map((scene) => ({
    ...scene,
    shots: shots
      .filter(({ sceneId }) => sceneId === scene.id)
      .map(({ sceneId: _sceneId, ...shot }) => shot),
  }));
};

export const findScript = (db: Database, episodeId: EpisodeId): Script | undefined => {
  const script = db.select().from(scripts).where(eq(scripts.episodeId, episodeId)).get();
  if (!script) {
    return undefined;
  }
  const { approvedAt, hook, id, options, question } = script;
  return {
    approvedAt,
    hook,
    id,
    options,
    places: listPlaces(db, id),
    question,
    scenes: listScenes(db, id),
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
