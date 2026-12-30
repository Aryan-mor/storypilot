import { listCast } from "@packages/db/characters/query";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { findPersonLook, type SavedShot, type Script } from "@packages/db/scripts/query";
import { storyOfEpisode } from "../stories/story-languages";
import { mustFindWorld } from "../worlds/must-find-world";
import { subjectOf } from "../worlds/subject-of";
import type { SeenPerson } from "./person-words";

/** Everyone in the picture of a shot, in its order. */
export const listSeenPeople = (
  db: Database,
  episodeId: EpisodeId,
  { looks }: Pick<Script, "looks">,
  { characters }: Pick<SavedShot, "characters">,
): SeenPerson[] => {
  const world = mustFindWorld(db, storyOfEpisode(db, episodeId).world);
  const cast = new Map(listCast(db, episodeId).map((character) => [character.id, character]));
  return characters.map(({ id, look }) => {
    const character = cast.get(id);
    if (!character) {
      throw new Error("The script uses a character that is not in this episode");
    }
    const { description, kind } = character;
    return {
      description,
      kind,
      outfit: look === null ? null : findPersonLook(looks, { id, look }).outfit,
      subject: subjectOf(world, kind),
    };
  });
};
