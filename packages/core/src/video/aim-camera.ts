import type { CharacterId } from "@packages/db/characters/character-id";
import type { FindFaces } from "@packages/faces/face";
import { faceOf, type KnownPerson } from "@packages/faces/match-faces";
import type { Reel } from "@packages/render/reel";

/** What it takes to find the speakers of a shot in its picture. */
export interface SpokenShot {
  /** The people of the scene, with the files of their sheets. */
  people: readonly { id: CharacterId; sheets: readonly string[] }[];
  /** Who says each line. Null for the narrator. */
  speakers: readonly (CharacterId | null)[];
}

const knownPeople = async (
  findFaces: FindFaces,
  people: SpokenShot["people"],
  signal: AbortSignal,
): Promise<KnownPerson<CharacterId>[]> => {
  const known: KnownPerson<CharacterId>[] = [];
  for (const { id, sheets } of people) {
    const faces = [];
    for (const sheet of sheets) {
      faces.push(...(await findFaces(sheet, "whole", signal)));
    }
    known.push({ faces, id });
  }
  return known;
};

/** The reel with the face of whoever says each line, where it can be told in the picture. */
export const aimCamera = async (
  reel: Reel,
  spoken: readonly SpokenShot[],
  findFaces: FindFaces,
  signal: AbortSignal,
): Promise<Reel> => {
  // A sheet is the same in every shot, and a picture can be too.
  const seen = new Map<string, ReturnType<FindFaces>>();
  const findOnce: FindFaces = (file, frame) => {
    const key = `${frame}:${file}`;
    const found = seen.get(key) ?? findFaces(file, frame, signal);
    seen.set(key, found);
    return found;
  };
  const shots = [];
  for (const [index, shot] of reel.shots.entries()) {
    const { people = [], speakers = [] } = spoken[index] ?? {};
    const ids = new Set(people.map(({ id }) => id));
    const isSpoken = speakers.some((speaker) => speaker !== null && ids.has(speaker));
    if (shot.video || !isSpoken) {
      shots.push(shot);
      continue;
    }
    const known = await knownPeople(findOnce, people, signal);
    const found = await findOnce(shot.image, "screen");
    const faces = speakers.map((speaker) =>
      speaker === null ? null : faceOf(found, known, speaker),
    );
    shots.push({ ...shot, faces });
  }
  return { ...reel, shots };
};
