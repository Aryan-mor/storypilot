import { randomUUID } from "node:crypto";
import path from "node:path";
import { approveIdentity, insertCharacter, saveIdentity } from "@packages/db/characters/query";
import type { Character } from "@packages/db/characters/table";
import { openDatabase, type Database } from "@packages/db/database";
import { chooseCast, insertEpisode } from "@packages/db/episodes/query";
import type { Episode } from "@packages/db/episodes/table";
import { pictureNameSchema } from "@packages/db/pictures/picture-name";
import { insertProject } from "@packages/db/projects/query";
import {
  findScript,
  type LineContent,
  type SavedShot,
  type ScriptContent,
  type ShotContent,
} from "@packages/db/scripts/query";
import { insertStory } from "@packages/db/stories/query";
import type { Story } from "@packages/db/stories/table";
import { keyOf, readCast } from "../scripts/cast";
import { keepScript } from "../scripts/keep-script";
import { approveEpisodeScript } from "../scripts/write-script";
import { approvePictures, ITEM_KINDS, keepDrawing, listDrawable } from "../storyboard/storyboard";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");

export interface TestEpisode {
  approveScript: () => void;
  db: Database;
  /** Draws and approves the picture of every place and shot. */
  draw: () => void;
  episode: Episode;
  ida: Character;
  /** The key of a character in the messages to the writer. */
  key: (character: Character) => string;
  /** Saves a script with one scene of these shots. */
  save: (...shots: readonly ShotContent[]) => void;
  shots: () => SavedShot[];
  story: Story;
  tom: Character;
}

/** For tests: who is in the picture, and who speaks one line each. Null is the narrator. */
export const testShot = (
  picture: string,
  people: readonly Character[],
  ...speakers: readonly (Character | null)[]
): ShotContent => ({
  characters: people.map(({ id }) => ({ id, look: null })),
  lines: speakers.map((speaker, index): LineContent => ({
    speaker: speaker?.id ?? null,
    style: "low",
    text: `Line ${String(index + 1)} of ${speaker?.name ?? "the narrator"}.`,
  })),
  motion: "static",
  picture,
});

const scriptOf = (shots: readonly ShotContent[]): ScriptContent => ({
  ending: "end_of_story",
  hook: "Now",
  looks: [],
  options: [],
  places: [{ description: "Small", name: "bakery" }],
  question: "",
  scenes: [{ place: "bakery", shots, time: "dawn" }],
});

/** For tests: an episode of a story in English, Persian and German, with a woman and a man. */
export const createTestEpisode = (): TestEpisode => {
  const db = openDatabase(":memory:", MIGRATIONS);
  const story = insertStory(db, insertProject(db, "Shop").id, "Late letter", undefined, {
    languages: ["en", "fa", "de"],
    originalLanguage: "en",
  });
  const episode = insertEpisode(db, story.id);
  const ida = insertCharacter(db, { description: "A tall woman; long dark hair", name: "Ida" });
  const tom = insertCharacter(db, { description: "A man; short grey hair", name: "Tom" });
  chooseCast(db, episode.id, [ida.id, tom.id]);
  const picture = () => pictureNameSchema.parse(`${randomUUID()}.png`);

  const approveScript = (): void => {
    const id = findScript(db, episode.id)?.id;
    if (id) {
      approveEpisodeScript(db, episode.id, id);
    }
  };

  return {
    approveScript,
    db,
    draw: () => {
      for (const { id } of [ida, tom]) {
        const sheet = picture();
        saveIdentity(db, id, sheet);
        approveIdentity(db, id, sheet);
      }
      // In the order of the kinds, because the later ones are drawn from the earlier.
      for (const kind of ITEM_KINDS) {
        for (const item of listDrawable(db, episode.id)) {
          if (item.kind === kind && item.drawing) {
            const drawn = picture();
            keepDrawing(db, episode.id, item.drawing, drawn);
            approvePictures(db, episode.id, [{ itemId: item.id, picture: drawn }]);
          }
        }
      }
    },
    episode,
    ida,
    key: ({ id }) => keyOf(readCast(db, episode.id), id),
    save: (...shots) => {
      const wish = { ending: "end_of_story", idea: "A letter", language: "en" } as const;
      keepScript(db, episode.id, wish, scriptOf(shots));
    },
    shots: () => findScript(db, episode.id)?.scenes.flatMap(({ shots }) => shots) ?? [],
    story,
    tom,
  };
};
