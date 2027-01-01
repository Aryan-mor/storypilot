import type { CharacterId } from "@packages/db/characters/character-id";
import type { SavedShot } from "@packages/db/scripts/query";

/**
 * What a video of a shot shows. `shared` has nobody seen speaking, so every language uses the same
 * video. `onCamera` shows one person speaking, so each spoken language needs its own. The video model
 * moves the lips of one person only: when two or more speak in a shot, the one with the most lines is
 * seen speaking until somebody chooses another, and the shot is warned about (see `shotWarning`).
 */
export type ShotKind = { kind: "onCamera"; speaker: CharacterId } | { kind: "shared" };

/** Everyone who is in the picture and says a line there, in the order of the lines. */
export const visibleSpeakers = ({
  characters,
  lines,
}: Pick<SavedShot, "characters" | "lines">): CharacterId[] => {
  const inPicture = new Set(characters.map(({ id }) => id));
  const speaking = lines.map(({ speaker }) => speaker).filter((id) => id !== null);
  return [...new Set(speaking)].filter((id) => inPicture.has(id));
};

/** The visible speaker with the most lines. The first one to speak wins a tie. */
const mainSpeaker = (shot: Pick<SavedShot, "characters" | "lines">, speakers: CharacterId[]) => {
  const linesOf = (id: CharacterId): number =>
    shot.lines.filter(({ speaker }) => speaker === id).length;
  return speakers.reduce((best, id) => (linesOf(id) > linesOf(best) ? id : best));
};

/** What was decided wins. Until then the script says it. */
export const shotKind = (shot: Pick<SavedShot, "characters" | "lines" | "onScreen">): ShotKind => {
  if (shot.onScreen) {
    const { speaker } = shot.onScreen;
    return speaker === null ? { kind: "shared" } : { kind: "onCamera", speaker };
  }
  const speakers = visibleSpeakers(shot);
  const [first] = speakers;
  return first === undefined
    ? { kind: "shared" }
    : { kind: "onCamera", speaker: mainSpeaker(shot, speakers) };
};
