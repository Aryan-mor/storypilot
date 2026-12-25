import { insertLook, keepLookInStory, listLooks } from "@packages/db/characters/look-query";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { findScript, linkScriptLook } from "@packages/db/scripts/query";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { freeName } from "../library/free-name";

/**
 * Moves the new looks of an approved script to the library. They belong to its story, so a broken
 * arm does not reach the other ones.
 */
export const adoptLooks = (db: Database, episodeId: EpisodeId): void => {
  const { storyId } = mustFindEpisode(db, episodeId);
  for (const { characterId, id, lookId, name, outfit } of findScript(db, episodeId)?.looks ?? []) {
    if (!lookId) {
      const taken = new Set(listLooks(db, characterId).map((look) => look.name));
      const look = insertLook(db, characterId, {
        name: freeName(name, (candidate) => taken.has(candidate)),
        outfit,
      });
      keepLookInStory(db, look.id, storyId);
      linkScriptLook(db, id, look.id);
    }
  }
};
