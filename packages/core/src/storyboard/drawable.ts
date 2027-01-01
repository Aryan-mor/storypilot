import { createHash } from "node:crypto";
import type { CharacterId, LookId } from "@packages/db/characters/character-id";
import type { Database } from "@packages/db/database";
import type { PictureName } from "@packages/db/pictures/picture-name";
import type { PlaceId } from "@packages/db/places/place-id";
import type { EpisodePlace } from "@packages/db/places/query";
import { findPersonLook, type PersonContent, type SavedLook } from "@packages/db/scripts/query";
import type { SceneId, ScriptPlaceId, ShotId } from "@packages/db/scripts/script-id";
import type { EpisodePicture } from "@packages/db/storyboard/table";
import type { Subject } from "@packages/db/worlds/worlds";
import { approvePlaceFirst, type PlaceDrawing } from "../places/place-pictures";
import { toProblem } from "../problem";
import { checkChildWords } from "../worlds/child-safety";
import type { World } from "../worlds/world";

export type StoryboardItemId = SceneId | ScriptPlaceId | ShotId;
/** In the order to draw them in. */
export const ITEM_KINDS = ["place", "scene", "shot"] as const;
export type StoryboardItemKind = (typeof ITEM_KINDS)[number];

/**
 * The picture of one place, scene or shot of a script. That of a place is the newest of the library.
 * That of a scene is its main picture, with everybody in their place.
 */
export interface StoryboardItem {
  approvedAt: Date | null;
  /** What the script says the picture shows. */
  description: string;
  /**
   * Why it cannot be drawn, although the picture that it has can still be approved and replaced by the
   * user's own. Only a shot that waits for the main picture of its scene has one.
   */
  drawWaitingFor: string | null;
  id: StoryboardItemId;
  /** The picture of a changed place shows an older picture of the place before. */
  isOutdated: boolean;
  /** The user approved what the episode uses, which can be an older picture of a place. */
  isReady: boolean;
  kind: StoryboardItemKind;
  /** A newer approved picture of a place. The shots use it only when the user says so. */
  newPicture: PictureName | null;
  picture: PictureName | null;
  /** The place a scene or shot is drawn in, or the place that a changed place is drawn from. */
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

/** A sheet among the references of a picture. */
export interface UsedSheet extends PersonSheet {
  picture: PictureName;
}

/** What a scene or shot is drawn in. */
export interface UsedPlace {
  picture: PictureName;
  placeId: PlaceId;
}

/** What Flow gets for the main picture of a scene or for a shot. */
export interface EpisodeDrawing {
  /** The same for as long as the picture would be drawn from the same words and references. */
  key: string;
  kind: "scene" | "shot";
  /** A child is in it, so what the user adds to the prompt is checked too. */
  hasChild?: boolean;
  /** The character sheets among the references. */
  sheets: readonly UsedSheet[];
  /** The place that it is drawn in, also when a main picture is sent instead of its picture. */
  place: UsedPlace;
  prompt: string;
  references: readonly PictureName[];
}

export type Drawing = EpisodeDrawing | (PlaceDrawing & { kind: "place" });

export interface DrawableItem extends StoryboardItem {
  /** Missing while a reference picture is not there. */
  drawing: Drawing | null;
}

export interface StoryboardPlace {
  item: DrawableItem;
  /** Empty while there is no picture to draw a shot in. */
  used: UsedPlace | null;
}

export interface CastFacts {
  name: string;
  subject: Subject;
}

/** What the pictures of an episode are read from. */
export interface Context {
  cast: ReadonlyMap<CharacterId, CastFacts>;
  db: Database;
  isScriptApproved: boolean;
  looks: readonly SavedLook[];
  people: readonly StoryboardPerson[];
  places: ReadonlyMap<PlaceId, EpisodePlace>;
  saved: ReadonlyMap<string, EpisodePicture>;
  world: World;
}

export const SCRIPT_FIRST = "Approve the script first";

export const NOTHING_DRAWN = {
  approvedAt: null,
  drawing: null,
  drawWaitingFor: null,
  isOutdated: false,
  newPicture: null,
  picture: null,
} as const;

// The words of the script and not the whole prompt, so better prompts keep the saved pictures.
export const keyOf = (words: readonly string[], references: readonly PictureName[]): string =>
  createHash("sha256")
    .update(JSON.stringify([words, references]))
    .digest("hex");

/** Said instead of thrown, so that the other pictures of the episode can still be read. */
export const unsafeWords = (prompt: string): string | null => {
  try {
    checkChildWords(prompt);
    return null;
  } catch (error) {
    return toProblem(error).problem;
  }
};

export const factsOf = ({ cast }: Context, id: CharacterId): CastFacts => {
  const facts = cast.get(id);
  if (!facts) {
    throw new Error("The script uses a character that is not in this episode");
  }
  return facts;
};

/** Undefined for a new look, which enters the library when the user approves the script. */
export const personOf = (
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

export const sheetsOf = (people: readonly StoryboardPerson[]): UsedSheet[] =>
  people.flatMap(({ characterId, lookId, picture }) =>
    picture ? [{ characterId, lookId, picture }] : [],
  );

/** What a scene or shot waits for before it can be drawn or approved. */
export const pictureBlocker = (
  { isScriptApproved }: Context,
  people: readonly StoryboardPerson[],
  place: StoryboardItem,
): string | null => {
  if (!isScriptApproved) {
    return SCRIPT_FIRST;
  }
  const unready = people.find(({ isReady }) => !isReady);
  if (unready) {
    return `Approve the ${unready.lookId ? "outfit" : "identity"} sheet of ${unready.title} first`;
  }
  return place.isReady ? null : approvePlaceFirst(place.title);
};

interface DrawingSource extends Pick<
  EpisodeDrawing,
  "hasChild" | "kind" | "place" | "prompt" | "sheets"
> {
  /** Sheets that help to draw the picture, but have no part in its key. */
  background?: readonly UsedSheet[];
  /** The picture that is sent after the sheets. The place picture when left out. */
  sent?: PictureName | undefined;
  /** What the script says, which with the sheets and the place makes the key. */
  words: readonly string[];
}

export const episodeDrawing = ({
  background = [],
  sent,
  words,
  ...drawing
}: DrawingSource): EpisodeDrawing => {
  const sheets = drawing.sheets.map(({ picture }) => picture);
  return {
    ...drawing,
    key: keyOf([drawing.kind, ...words], [...sheets, drawing.place.picture]),
    references: [
      ...sheets,
      ...background.map(({ picture }) => picture),
      sent ?? drawing.place.picture,
    ],
  };
};

/** What the episode saved for this drawing. */
export const savedState = ({ saved }: Context, drawing: EpisodeDrawing | null) => {
  const row = drawing ? saved.get(drawing.key) : undefined;
  return {
    approvedAt: row?.approvedAt ?? null,
    drawing,
    isReady: row !== undefined && row.approvedAt !== null,
    picture: row?.picture ?? null,
  };
};
