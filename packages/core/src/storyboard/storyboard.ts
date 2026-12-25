import { createHash } from "node:crypto";
import type { CharacterId } from "@packages/db/characters/character-id";
import { listCharacters } from "@packages/db/characters/query";
import { findSheet } from "@packages/db/characters/sheet-query";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { PictureName } from "@packages/db/pictures/picture-name";
import {
  findScript,
  type SavedPlace,
  type SavedScene,
  type SavedShot,
} from "@packages/db/scripts/query";
import type { PlaceId, ShotId } from "@packages/db/scripts/script-id";
import type { StoryId } from "@packages/db/stories/story-id";
import { approveEpisodePicture, listEpisodePictures } from "@packages/db/storyboard/query";
import type { EpisodePicture } from "@packages/db/storyboard/table";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { changedPlacePrompt, placePrompt, shotPrompt } from "./prompts";

export type StoryboardItemId = PlaceId | ShotId;
export const ITEM_KINDS = ["place", "shot"] as const;
export type StoryboardItemKind = (typeof ITEM_KINDS)[number];

/** The picture of one place or shot of a script. */
export interface StoryboardItem {
  approvedAt: Date | null;
  /** What the script says the picture shows. */
  description: string;
  id: StoryboardItemId;
  kind: StoryboardItemKind;
  picture: PictureName | null;
  /** The place a shot is drawn in, or the place that a changed place is drawn from. */
  source: string | null;
  title: string;
  /** Why it cannot be drawn or approved yet. */
  waitingFor: string | null;
}

export interface Storyboard {
  places: StoryboardItem[];
  shots: StoryboardItem[];
}

/** What Flow gets for one picture. */
interface Drawing {
  /** The same for as long as the picture would be drawn from the same words and references. */
  key: string;
  prompt: string;
  references: readonly PictureName[];
}

export interface DrawableItem extends StoryboardItem {
  /** Missing while a reference picture is not there. */
  drawing: Drawing | null;
}

const SCRIPT_FIRST = "Approve the script first";
const REPLACED = "This picture was replaced. Look at the new one first";

interface Person {
  name: string;
  /** Its outfit sheet, approved or not. */
  sheet: PictureName | undefined;
  isApproved: boolean;
}

interface Context {
  isScriptApproved: boolean;
  people: ReadonlyMap<CharacterId, Person>;
  saved: ReadonlyMap<string, EpisodePicture>;
}

// The words of the script and not the whole prompt, so better prompts keep the saved pictures.
const keyOf = (words: readonly string[], references: readonly PictureName[]): string =>
  createHash("sha256")
    .update(JSON.stringify([words, references]))
    .digest("hex");

type ItemText = Pick<
  StoryboardItem,
  "description" | "id" | "kind" | "source" | "title" | "waitingFor"
>;

const toItem = ({ saved }: Context, text: ItemText, drawing: Drawing | null): DrawableItem => {
  const row = drawing ? saved.get(drawing.key) : undefined;
  return {
    ...text,
    approvedAt: row?.approvedAt ?? null,
    drawing,
    picture: row?.picture ?? null,
  };
};

const placeBlocker = (place: DrawableItem): string | null =>
  place.approvedAt ? null : `Approve the picture of the place "${place.title}" first`;

/** A changed place is drawn from the place before, so it has no drawing until that has a picture. */
const placeDrawing = (
  { description, name }: SavedPlace,
  base: DrawableItem | undefined,
): Drawing | null => {
  const words = ["place", name, description];
  if (!base) {
    return { key: keyOf(words, []), prompt: placePrompt({ description, name }), references: [] };
  }
  if (!base.picture) {
    return null;
  }
  const references = [base.picture];
  return {
    key: keyOf(words, references),
    prompt: changedPlacePrompt({ description, name }),
    references,
  };
};

const placeItem = (
  context: Context,
  place: SavedPlace,
  base: DrawableItem | undefined,
): DrawableItem => {
  const { changedFrom, description, id, name } = place;
  const blocker = base ? placeBlocker(base) : null;
  return toItem(
    context,
    {
      description,
      id,
      kind: "place",
      source: changedFrom,
      title: name,
      waitingFor: context.isScriptApproved ? blocker : SCRIPT_FIRST,
    },
    placeDrawing(place, base),
  );
};

const findPlaceItem = (places: readonly DrawableItem[], name: string): DrawableItem => {
  const place = places.find(({ title }) => title === name);
  if (!place) {
    throw new Error(`The script has no place "${name}"`);
  }
  return place;
};

/** In the order of the script, where a place comes before the places that changed from it. */
const placeItems = (context: Context, places: readonly SavedPlace[]): DrawableItem[] => {
  const items: DrawableItem[] = [];
  for (const place of places) {
    const base = place.changedFrom ? findPlaceItem(items, place.changedFrom) : undefined;
    items.push(placeItem(context, place, base));
  }
  return items;
};

const personOf = ({ people }: Context, id: CharacterId): Person => {
  const person = people.get(id);
  if (!person) {
    throw new Error("The script uses a character that is not in this story");
  }
  return person;
};

const shotBlocker = (
  context: Context,
  people: readonly Person[],
  place: DrawableItem,
): string | null => {
  if (!context.isScriptApproved) {
    return SCRIPT_FIRST;
  }
  const unready = people.find(({ isApproved }) => !isApproved);
  if (unready) {
    return `Approve the outfit sheet of ${unready.name} first`;
  }
  return placeBlocker(place);
};

interface ShotSource {
  number: number;
  place: DrawableItem;
  shot: SavedShot;
  time: string;
}

const shotItem = (context: Context, { number, place, shot, time }: ShotSource): DrawableItem => {
  const people = shot.characters.map((id) => personOf(context, id));
  const references = [...people.map(({ sheet }) => sheet), place.picture ?? undefined];
  const isComplete = references.every((picture) => picture !== undefined);
  const prompt = shotPrompt({
    names: people.map(({ name }) => name),
    picture: shot.picture,
    place: place.title,
    time,
  });
  return toItem(
    context,
    {
      description: shot.picture,
      id: shot.id,
      kind: "shot",
      source: place.title,
      title: `Shot ${number}`,
      waitingFor: shotBlocker(context, people, place),
    },
    isComplete
      ? { key: keyOf(["shot", shot.picture, time], references), prompt, references }
      : null,
  );
};

const readPeople = (db: Database, storyId: StoryId): Context["people"] =>
  new Map(
    listCharacters(db, storyId).map(({ id, name }) => {
      const sheet = findSheet(db, id, "outfit");
      return [id, { isApproved: Boolean(sheet?.approvedAt), name, sheet: sheet?.picture }];
    }),
  );

const shotItems = (
  context: Context,
  scenes: readonly SavedScene[],
  places: readonly DrawableItem[],
): DrawableItem[] =>
  scenes
    .flatMap(({ place, shots, time }) => shots.map((shot) => ({ place, shot, time })))
    .map(({ place, shot, time }, index) =>
      shotItem(context, {
        number: index + 1,
        place: findPlaceItem(places, place),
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
    isScriptApproved: script.approvedAt !== null,
    people: readPeople(db, mustFindEpisode(db, episodeId).storyId),
    saved: new Map(listEpisodePictures(db, episodeId).map((row) => [row.key, row])),
  };
  const places = placeItems(context, script.places);
  return [...places, ...shotItems(context, script.scenes, places)];
};

export const readStoryboard = (db: Database, episodeId: EpisodeId): Storyboard => {
  const items = listDrawable(db, episodeId).map(({ drawing: _drawing, ...item }) => item);
  return {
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

/** One picture that the user looked at. */
export interface SeenPicture {
  itemId: StoryboardItemId;
  picture: PictureName;
}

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
  const checked = seen.map(({ itemId, picture }) => {
    const item = mustFindItem(items, itemId);
    if (item.waitingFor) {
      throw new Error(item.waitingFor);
    }
    if (!item.drawing || item.picture !== picture) {
      throw new Error(REPLACED);
    }
    return { key: item.drawing.key, picture };
  });
  for (const { key, picture } of checked) {
    approveEpisodePicture(db, episodeId, key, picture);
  }
};
