import { and, asc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import type { CharacterId, LookId } from "../characters/character-id";
import { looks } from "../characters/table";
import type { Database } from "../database";
import type { EpisodeId } from "../episodes/episode-id";
import type { PlaceId } from "../places/place-id";
import { listPlaces } from "../places/query";
import { isQuestionEnding, type EpisodeEnding } from "./endings";
import type { Motion } from "./motions";
import { insertScenePositions, listScenePositions, type ScenePosition } from "./position-query";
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
import type { Framing, OnScreenDecider, SfxKind } from "./style-enums";
import {
  scenePositions,
  scriptLooks,
  scriptPlaces,
  scripts,
  scriptScenes,
  scriptShots,
  scriptVersions,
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
  /** The name of one of the looks of the script. Empty for the character in their own clothes. */
  look: string | null;
}

/** Who is seen speaking in the video of a shot. */
export interface OnScreen {
  by: OnScreenDecider;
  /** Null when nobody is seen speaking. */
  speaker: CharacterId | null;
}

export interface ShotContent {
  characters: readonly PersonContent[];
  cropX?: number | null | undefined;
  cropY?: number | null | undefined;
  cropZoom?: number | null | undefined;
  flashbackCaption?: string | undefined;
  framing?: Framing | undefined;
  isFlashback?: boolean | undefined;
  lines: readonly LineContent[];
  motion: Motion;
  /** The small movement that a video of this shot shows. */
  movement?: string | undefined;
  /** Null while nobody decided it, and then the lines say it. */
  onScreen?: OnScreen | null | undefined;
  picture: string;
  /** Zero-based index of an earlier shot in the script whose generated picture this shot reuses. */
  reusePictureOf?: number | null | undefined;
  sfx?: SfxKind | undefined;
  /** The picture is wanted for this shot, also in an episode of videos. */
  usesPicture?: boolean | undefined;
}

interface SceneContent<Shot> {
  flashbackCaption?: string | undefined;
  isFlashback?: boolean | undefined;
  /** The name of one of the places. */
  place: string;
  /** Who is where, from the viewer's left to right. */
  positions?: readonly ScenePosition[] | undefined;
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
  /** Absent on an older caller, which still means a question. */
  ending?: EpisodeEnding;
  hook: string;
  /** The looks that the script uses. */
  looks: readonly Look[];
  options: readonly string[];
  places: readonly Place[];
  question: string;
  scenes: readonly Scene[];
  /** Closing teaser of a to-be-continued episode. Empty when missing or unused. */
  teaser?: string;
}

export type ScriptContent = Content<PlaceContent, LookContent, SceneContent<ShotContent>>;

export type SavedShot = Omit<
  ShotContent,
  | "cropX"
  | "cropY"
  | "cropZoom"
  | "flashbackCaption"
  | "framing"
  | "isFlashback"
  | "movement"
  | "onScreen"
  | "reusePictureOf"
  | "sfx"
  | "usesPicture"
> & {
  cropX: number | null;
  cropY: number | null;
  cropZoom: number | null;
  flashbackCaption: string;
  framing: Framing;
  id: ShotId;
  isFlashback: boolean;
  movement: string;
  onScreen: OnScreen | null;
  /** Says the same as `reuseShotId`, but stays true for a copy, whose shots get new ids. */
  reusePictureOf: number | null;
  reuseShotId: ShotId | null;
  sfx: SfxKind;
  usesPicture: boolean;
};

export type SavedScene = Omit<
  SceneContent<SavedShot>,
  "flashbackCaption" | "isFlashback" | "positions"
> & {
  flashbackCaption: string;
  id: SceneId;
  isFlashback: boolean;
  positions: readonly ScenePosition[];
};

export type SavedPlace = PlaceContent & {
  changedFrom: string | null;
  id: ScriptPlaceId;
  placeId: PlaceId | null;
};

export type SavedLook = LookContent & { id: ScriptLookId; lookId: LookId | null };

export interface Script extends Content<SavedPlace, SavedLook, SavedScene> {
  approvedAt: Date | null;
  ending: EpisodeEnding;
  id: ScriptId;
  teaser: string;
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
  const ending = content.ending ?? "question";
  const vote = isQuestionEnding(ending);
  const teaser = ending === "to_be_continued" ? (content.teaser ?? "") : "";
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
        ending,
        episodeId,
        hook,
        id: scriptId,
        options: vote ? [...options] : [],
        question: vote ? question : "",
        teaser,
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
    const createdShotIds: ShotId[] = [];
    for (const [
      scenePosition,
      { flashbackCaption = "", isFlashback = false, place, positions = [], shots, time },
    ] of content.scenes.entries()) {
      const sceneId = sceneIdSchema.parse(randomUUID());
      const placeId = placeIdOf(places, place);
      tx.insert(scriptScenes)
        .values({
          flashbackCaption: isFlashback ? flashbackCaption : "",
          id: sceneId,
          isFlashback,
          placeId,
          position: scenePosition,
          scriptId,
          time,
        })
        .run();
      insertScenePositions(tx, sceneId, positions);
      for (const [shotPosition, shot] of shots.entries()) {
        const shotId = shotIdSchema.parse(randomUUID());
        // The list has only the earlier shots, so no shot can reuse itself or a later one.
        const reuseShotId = createdShotIds[shot.reusePictureOf ?? -1] ?? null;
        createdShotIds.push(shotId);
        const shotFlashback = shot.isFlashback ?? false;
        tx.insert(scriptShots)
          .values({
            cropX: shot.cropX ?? null,
            cropY: shot.cropY ?? null,
            cropZoom: shot.cropZoom ?? null,
            flashbackCaption: shotFlashback ? (shot.flashbackCaption ?? "") : "",
            framing: shot.framing ?? "wide",
            id: shotId,
            isFlashback: shotFlashback,
            motion: shot.motion,
            movement: shot.movement ?? "",
            onScreenBy: shot.onScreen?.by ?? null,
            onScreenSpeakerId: shot.onScreen?.speaker ?? null,
            picture: shot.picture,
            position: shotPosition,
            reuseShotId,
            sceneId,
            sfx: shot.sfx ?? "none",
            usesPicture: shot.usesPicture ?? false,
          })
          .run();
        for (const [position, person] of shot.characters.entries()) {
          const lookId = person.look === null ? null : findPersonLook(ownLooks, person).id;
          tx.insert(shotCharacters)
            .values({ characterId: person.id, lookId, position, shotId })
            .run();
        }
        for (const [position, { speaker, style, text }] of shot.lines.entries()) {
          tx.insert(shotLines).values({ position, shotId, speakerId: speaker, style, text }).run();
        }
      }
    }
  });
};

type ShotRow = Omit<SavedShot, "reusePictureOf"> & { sceneId: SceneId };

const listShots = (
  db: Database,
  sceneIds: SceneId[],
  savedLooks: readonly SavedLook[],
): ShotRow[] => {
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
  return shots.map(
    ({
      cropX,
      cropY,
      cropZoom,
      flashbackCaption,
      framing,
      id,
      isFlashback,
      motion,
      movement,
      onScreenBy,
      onScreenSpeakerId,
      picture,
      reuseShotId,
      sceneId,
      sfx,
      usesPicture,
    }) => ({
      characters: people
        .filter(({ shotId }) => shotId === id)
        .map(({ characterId, lookId }) => ({
          id: characterId,
          look: (lookId && lookNames.get(lookId)) ?? null,
        })),
      cropX,
      cropY,
      cropZoom,
      flashbackCaption,
      framing,
      id,
      isFlashback,
      lines: lines
        .filter(({ shotId }) => shotId === id)
        .map(({ speakerId, style, text }) => ({ speaker: speakerId, style, text })),
      motion,
      movement,
      onScreen: onScreenBy && { by: onScreenBy, speaker: onScreenSpeakerId },
      picture,
      reuseShotId,
      sceneId,
      sfx,
      usesPicture,
    }),
  );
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

/** Null for a shot that has its own picture. */
const indexIn = (order: readonly ShotId[], reused: ShotId | null): number | null => {
  const index = reused ? order.indexOf(reused) : -1;
  return index === -1 ? null : index;
};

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
  const shotsOf = (scene: SceneId) => shots.filter(({ sceneId }) => sceneId === scene);
  const order = scenes.flatMap(({ id }) => shotsOf(id).map((shot) => shot.id));
  const positionsOf = listScenePositions(
    db,
    scenes.map(({ id }) => id),
  );
  return scenes.map(({ flashbackCaption, id, isFlashback, placeId, time }) => ({
    flashbackCaption,
    id,
    isFlashback,
    place: names.get(placeId) ?? "",
    positions: positionsOf(id),
    shots: shotsOf(id).map(({ sceneId: _sceneId, ...shot }) => ({
      ...shot,
      reusePictureOf: indexIn(order, shot.reuseShotId),
    })),
    time,
  }));
};

export const findScript = (db: Database, episodeId: EpisodeId): Script | undefined => {
  const script = db.select().from(scripts).where(eq(scripts.episodeId, episodeId)).get();
  if (!script) {
    return undefined;
  }
  const { approvedAt, ending, hook, id, options, question, teaser } = script;
  const places = listScriptPlaces(db, id);
  const savedLooks = listScriptLooks(db, id);
  return {
    approvedAt,
    ending,
    hook,
    id,
    looks: savedLooks,
    options,
    places,
    question,
    scenes: listScenes(db, id, places, savedLooks),
    teaser: ending === "to_be_continued" ? teaser : "",
  };
};

const withdrawVersions = (
  db: Pick<Database, "select" | "update">,
  episodeId: EpisodeId,
  options: readonly string[],
  clearVote: boolean,
  clearTeaser = false,
): void => {
  const versions = db
    .select()
    .from(scriptVersions)
    .where(eq(scriptVersions.episodeId, episodeId))
    .all();
  for (const version of versions) {
    const keepVote = !clearVote && version.options.length === options.length;
    db.update(scriptVersions)
      .set({
        approvedAt: null,
        needsReview: true,
        options: keepVote ? version.options : [],
        question: keepVote ? version.question : "",
        ...(clearTeaser ? { teaser: "" } : {}),
      })
      .where(
        and(eq(scriptVersions.episodeId, episodeId), eq(scriptVersions.language, version.language)),
      )
      .run();
  }
};

/**
 * Changes only how this script closes. The pictures and line ids stay. Approval of the script and of
 * every extra language is withdrawn. A question-free ending drops the saved vote.
 */
export const setScriptEnding = (
  db: Database,
  episodeId: EpisodeId,
  ending: EpisodeEnding,
): void => {
  const script = findScript(db, episodeId);
  if (!script) {
    throw new Error("This episode has no script yet");
  }
  if (script.ending === ending) {
    return;
  }
  const clearVote = !isQuestionEnding(ending);
  const keepTeaser = ending === "to_be_continued";
  db.transaction((tx) => {
    tx.update(scripts)
      .set({
        approvedAt: null,
        ending,
        ...(clearVote ? { options: [], question: "" } : {}),
        ...(keepTeaser ? {} : { teaser: "" }),
      })
      .where(eq(scripts.episodeId, episodeId))
      .run();
    withdrawVersions(tx, episodeId, clearVote ? [] : script.options, clearVote, !keepTeaser);
  });
};

/**
 * Writes the vote of a question script. Approval of the script and of every extra language is withdrawn.
 * The extra-language vote stays when it still has the same number of options.
 */
export const setScriptVote = (
  db: Database,
  episodeId: EpisodeId,
  question: string,
  options: readonly string[],
): void => {
  const script = findScript(db, episodeId);
  if (!script) {
    throw new Error("This episode has no script yet");
  }
  if (!isQuestionEnding(script.ending)) {
    throw new Error("This episode has no vote");
  }
  const same =
    script.question === question &&
    script.options.length === options.length &&
    script.options.every((option, index) => option === options[index]);
  if (same) {
    return;
  }
  db.transaction((tx) => {
    tx.update(scripts)
      .set({ approvedAt: null, options: [...options], question })
      .where(eq(scripts.episodeId, episodeId))
      .run();
    withdrawVersions(tx, episodeId, options, false);
  });
};

/**
 * Writes the closing teaser of a to-be-continued script. Shot ids, line ids and pictures stay.
 * Approval of the script and of every extra language is withdrawn.
 */
export const setScriptTeaser = (db: Database, episodeId: EpisodeId, teaser: string): void => {
  const script = findScript(db, episodeId);
  if (!script) {
    throw new Error("This episode has no script yet");
  }
  if (script.ending !== "to_be_continued") {
    throw new Error("This episode has no closing teaser");
  }
  if (script.teaser === teaser) {
    return;
  }
  db.transaction((tx) => {
    tx.update(scripts)
      .set({ approvedAt: null, teaser })
      .where(eq(scripts.episodeId, episodeId))
      .run();
    withdrawVersions(tx, episodeId, script.options, true);
  });
};

/** Marks or unmarks a scene as a flashback. Returns false when the scene does not exist. */
export const setSceneFlashback = (
  db: Database,
  sceneId: SceneId,
  flashback: { caption: string; isFlashback: boolean },
): boolean =>
  db
    .update(scriptScenes)
    .set({
      flashbackCaption: flashback.isFlashback ? flashback.caption : "",
      isFlashback: flashback.isFlashback,
    })
    .where(eq(scriptScenes.id, sceneId))
    .returning()
    .all().length > 0;

/** Marks or unmarks a shot as a flashback cut-in. Returns false when the shot does not exist. */
export const setShotFlashback = (
  db: Database,
  shotId: ShotId,
  flashback: { caption: string; isFlashback: boolean },
): boolean =>
  db
    .update(scriptShots)
    .set({
      flashbackCaption: flashback.isFlashback ? flashback.caption : "",
      isFlashback: flashback.isFlashback,
    })
    .where(eq(scriptShots.id, shotId))
    .returning()
    .all().length > 0;

export interface ShotFramingUpdate {
  cropX?: number | null | undefined;
  cropY?: number | null | undefined;
  cropZoom?: number | null | undefined;
  framing?: Framing | undefined;
  motion?: Motion | undefined;
  reuseShotId?: ShotId | null | undefined;
}

/** Updates framing, crop, motion, or picture reuse on one shot. Returns false when missing. */
export const setShotFraming = (
  db: Database,
  shotId: ShotId,
  update: ShotFramingUpdate,
): boolean => {
  const patch: Partial<typeof scriptShots.$inferInsert> = {};
  if (update.cropX !== undefined) {
    patch.cropX = update.cropX;
  }
  if (update.cropY !== undefined) {
    patch.cropY = update.cropY;
  }
  if (update.cropZoom !== undefined) {
    patch.cropZoom = update.cropZoom;
  }
  if (update.framing !== undefined) {
    patch.framing = update.framing;
  }
  if (update.motion !== undefined) {
    patch.motion = update.motion;
  }
  if (update.reuseShotId !== undefined) {
    patch.reuseShotId = update.reuseShotId;
  }
  return (
    db.update(scriptShots).set(patch).where(eq(scriptShots.id, shotId)).returning().all().length > 0
  );
};

/** Sets the sound effect of a shot. Returns false when the shot does not exist. */
export const setShotSfx = (db: Database, shotId: ShotId, sfx: SfxKind): boolean =>
  db.update(scriptShots).set({ sfx }).where(eq(scriptShots.id, shotId)).returning().all().length >
  0;

/** What a video of a shot needs beside its picture and its lines. */
export interface ShotVideoUpdate {
  movement?: string | undefined;
  onScreen?: OnScreen | null | undefined;
  usesPicture?: boolean | undefined;
}

/** Changes only what is given. Returns false when the shot does not exist. */
export const setShotVideo = (
  db: Pick<Database, "update">,
  shotId: ShotId,
  { movement, onScreen, usesPicture }: ShotVideoUpdate,
): boolean =>
  db
    .update(scriptShots)
    .set({
      movement,
      ...(onScreen === undefined
        ? {}
        : { onScreenBy: onScreen?.by ?? null, onScreenSpeakerId: onScreen?.speaker ?? null }),
      usesPicture,
    })
    .where(eq(scriptShots.id, shotId))
    .returning()
    .all().length > 0;

/** The episode whose newest script has this shot. */
export const findEpisodeOfShot = (db: Database, shotId: ShotId): EpisodeId | undefined =>
  db
    .select({ episodeId: scripts.episodeId })
    .from(scriptShots)
    .innerJoin(scriptScenes, eq(scriptScenes.id, scriptShots.sceneId))
    .innerJoin(scripts, eq(scripts.id, scriptScenes.scriptId))
    .where(eq(scriptShots.id, shotId))
    .get()?.episodeId;

/** False when the episode now has another version than the one that was approved. */
export const approveScript = (db: Database, episodeId: EpisodeId, id: ScriptId): boolean =>
  db
    .update(scripts)
    .set({ approvedAt: new Date() })
    .where(and(eq(scripts.id, id), eq(scripts.episodeId, episodeId)))
    .returning()
    .all().length > 0;

/** Whether a script shows the character, places it in a scene or lets it speak. */
export const isInScript = (db: Database, id: CharacterId): boolean =>
  db.select().from(shotCharacters).where(eq(shotCharacters.characterId, id)).get() !== undefined ||
  db.select().from(scenePositions).where(eq(scenePositions.characterId, id)).get() !== undefined ||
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
