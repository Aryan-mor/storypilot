import type { FaceBox, FoundFace } from "./face";

/** Two faces farther apart than this are taken for two people. */
const SAME_PERSON = 0.6;

export interface KnownPerson<Id> {
  /** The faces of the character sheets of this person. */
  faces: readonly FoundFace[];
  id: Id;
}

const distance = (a: Float32Array, b: Float32Array): number =>
  Math.hypot(...a.map((value, index) => value - (b[index] ?? 0)));

const closest = (face: FoundFace, known: readonly FoundFace[]): number =>
  Math.min(...known.map(({ descriptor }) => distance(face.descriptor, descriptor)));

/**
 * The face of one person in a picture, or null when none looks enough like them. Each face goes to
 * one person only, the closest pairs first, so that two people who look alike are told apart.
 */
export const faceOf = <Id>(
  found: readonly FoundFace[],
  people: readonly KnownPerson<Id>[],
  wanted: Id,
): FaceBox | null => {
  const pairs = found
    .flatMap((face) => people.map((person) => ({ face, person, far: closest(face, person.faces) })))
    .filter(({ far }) => far < SAME_PERSON)
    .sort((a, b) => a.far - b.far);
  const takenFaces = new Set<FoundFace>();
  const takenPeople = new Set<Id>();
  for (const { face, person } of pairs) {
    if (takenFaces.has(face) || takenPeople.has(person.id)) {
      continue;
    }
    if (person.id === wanted) {
      return face.box;
    }
    takenFaces.add(face);
    takenPeople.add(person.id);
  }
  return null;
};
