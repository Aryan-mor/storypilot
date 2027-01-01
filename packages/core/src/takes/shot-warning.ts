import type { CharacterId } from "@packages/db/characters/character-id";
import type { SavedShot } from "@packages/db/scripts/query";
import { shotKind, visibleSpeakers } from "./shot-kind";

const SPLIT =
  "Split it by speaker turns with scripts_splitShotBySpeaker (Split by speaker in the app)";

const listOf = (words: readonly string[]): string => {
  const last = words.at(-1);
  return words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${last ?? ""}`;
};

/**
 * What to tell the user when a shot shows more than one speaker. A video moves the lips of one
 * person, so the others would be heard while their lips stay still. Null when the shot is fine.
 */
export const shotWarning = (
  shot: Pick<SavedShot, "characters" | "lines" | "onScreen">,
  names: ReadonlyMap<CharacterId, string>,
): string | null => {
  const speakers = visibleSpeakers(shot);
  if (speakers.length < 2) {
    return null;
  }
  const kind = shotKind(shot);
  const nameOf = (id: CharacterId): string => names.get(id) ?? "Someone";
  const seen = kind.kind === "onCamera" ? kind.speaker : null;
  const unseen = speakers.filter((id) => id !== seen).map(nameOf);
  const isMany = unseen.length > 1;
  const shown = seen === null ? "Nobody is seen speaking" : `${nameOf(seen)} is seen speaking`;
  return `${listOf(unseen)} also ${isMany ? "speak" : "speaks"} in this shot, but a video moves the lips of one person only: ${shown}, and the lips of ${isMany ? "the others" : "the other"} stay still while the voice is heard. ${SPLIT}, so that each speaker is seen speaking.`;
};
