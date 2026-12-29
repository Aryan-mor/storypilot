import { randomUUID } from "node:crypto";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { insertEpisode } from "@packages/db/episodes/query";
import { pictureNameSchema } from "@packages/db/pictures/picture-name";
import { insertProject } from "@packages/db/projects/query";
import { findScript } from "@packages/db/scripts/query";
import {
  findScriptVersion,
  saveScriptVersion,
  type VersionLine,
} from "@packages/db/scripts/version-query";
import { insertStory } from "@packages/db/stories/query";
import { listEpisodePictures, readQueue } from "@packages/db/storyboard/query";
import { approvePictures, keepDrawing, listDrawable } from "../storyboard/storyboard";
import { readCast } from "./cast";
import { keepScript } from "./keep-script";
import { resolveLooks } from "./known-looks";
import { readKnownPlaces, resolvePlaces } from "./known-places";
import { findSpokenScript } from "./spoken-script";
import { approveEpisodeScript, approveEpisodeVersion } from "./write-script";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");

let db: Database;
let episodeId: EpisodeId;

beforeEach(() => {
  db = openDatabase(":memory:", MIGRATIONS);
  const project = insertProject(db, "Bakery");
  episodeId = insertEpisode(db, insertStory(db, project.id, "The letter").id).id;
});

afterEach(() => {
  closeDatabase(db);
});

const writeEnglish = (): void => {
  const resolved = resolveLooks(
    readCast(db, episodeId),
    resolvePlaces(readKnownPlaces(db, episodeId), {
      hook: "A letter",
      looks: [],
      options: ["Open it", "Burn it"],
      places: [{ description: "A small bakery", name: "bakery" }],
      question: "What now?",
      scenes: [
        {
          place: "bakery",
          shots: [
            {
              characters: [],
              lines: [{ speaker: null, style: "calm", text: "A letter came." }],
              motion: "static",
              picture: "A door",
            },
          ],
          time: "dawn",
        },
      ],
    }),
  );
  keepScript(db, episodeId, { idea: "A letter", language: "en" }, resolved);
  const id = findScript(db, episodeId)?.id;
  if (id) {
    approveEpisodeScript(db, episodeId, id);
  }
};

it("saves Persian lines without changing pictures or starting the queue", () => {
  writeEnglish();
  for (const { drawing, id } of listDrawable(db, episodeId)) {
    if (!drawing) {
      continue;
    }
    const picture = pictureNameSchema.parse(`${randomUUID()}.png`);
    keepDrawing(db, episodeId, drawing, picture);
    approvePictures(db, episodeId, [{ itemId: id, picture }]);
  }
  const pictures = listEpisodePictures(db, episodeId);
  const keys = listDrawable(db, episodeId).flatMap(({ drawing }) =>
    drawing && "key" in drawing ? [drawing.key] : [],
  );
  const shot = findScript(db, episodeId)?.scenes[0]?.shots[0];
  if (!shot) {
    throw new Error("No shot");
  }
  saveScriptVersion(db, episodeId, "fa", {
    hook: "یک نامه",
    lines: [{ position: 0, shotId: shot.id, style: "calm", text: "یک نامه آمد." }],
    options: ["بازش کن", "بسوزان"],
    question: "حالا چه؟",
  });
  approveEpisodeVersion(db, episodeId, "fa");
  expect(findScriptVersion(db, episodeId, "fa")?.approvedAt).not.toBeNull();
  expect(listEpisodePictures(db, episodeId)).toEqual(pictures);
  expect(
    listDrawable(db, episodeId).flatMap(({ drawing }) =>
      drawing && "key" in drawing ? [drawing.key] : [],
    ),
  ).toEqual(keys);
  expect(readQueue(db)).toBeUndefined();
});

const writePersian = (): void => {
  const shot = findScript(db, episodeId)?.scenes[0]?.shots[0];
  if (!shot) {
    throw new Error("No shot");
  }
  saveScriptVersion(db, episodeId, "fa", {
    hook: "یک نامه",
    lines: [{ position: 0, shotId: shot.id, style: "calm", text: "یک نامه آمد." }],
    options: ["بازش کن", "بسوزان"],
    question: "حالا چه؟",
  });
  approveEpisodeVersion(db, episodeId, "fa");
};

const replaceSource = (picture: string, texts: readonly string[]): void => {
  const resolved = resolveLooks(
    readCast(db, episodeId),
    resolvePlaces(readKnownPlaces(db, episodeId), {
      hook: "A letter",
      looks: [],
      options: ["Open it", "Burn it"],
      places: [{ description: "A small bakery", name: "bakery" }],
      question: "What now?",
      scenes: [
        {
          place: "bakery",
          shots: [
            {
              characters: [],
              lines: texts.map((text) => ({ speaker: null, style: "calm", text })),
              motion: "static",
              picture,
            },
          ],
          time: "dawn",
        },
      ],
    }),
  );
  keepScript(db, episodeId, { idea: "A letter", language: "en" }, resolved);
};

it("keeps Persian lines by position when the source shape stays the same", () => {
  writeEnglish();
  writePersian();
  replaceSource("A closed door", ["A letter came."]);
  const version = findScriptVersion(db, episodeId, "fa");
  expect(version).toMatchObject({
    approvedAt: null,
    needsReview: true,
    question: "حالا چه؟",
  });
  expect(version?.lines[0]?.text).toBe("یک نامه آمد.");
  expect(version?.lines[0]?.shotId).toBe(findScript(db, episodeId)?.scenes[0]?.shots[0]?.id);
});

it("drops Persian lines when a shot gains a line", () => {
  writeEnglish();
  writePersian();
  replaceSource("A door", ["A letter came.", "She opened it."]);
  expect(findScriptVersion(db, episodeId, "fa")).toBeUndefined();
});

const writeEnglishTwoLines = (): void => {
  const resolved = resolveLooks(
    readCast(db, episodeId),
    resolvePlaces(readKnownPlaces(db, episodeId), {
      hook: "A letter",
      looks: [],
      options: ["Open it", "Burn it"],
      places: [{ description: "A small bakery", name: "bakery" }],
      question: "What now?",
      scenes: [
        {
          place: "bakery",
          shots: [
            {
              characters: [],
              lines: [
                { speaker: null, style: "calm", text: "A letter came." },
                { speaker: null, style: "calm", text: "She opened it." },
              ],
              motion: "static",
              picture: "A door",
            },
          ],
          time: "dawn",
        },
      ],
    }),
  );
  keepScript(db, episodeId, { idea: "A letter", language: "en" }, resolved);
  const id = findScript(db, episodeId)?.id;
  if (id) {
    approveEpisodeScript(db, episodeId, id);
  }
};

const savePersianLines = (lines: readonly VersionLine[]): void => {
  saveScriptVersion(db, episodeId, "fa", {
    hook: "یک نامه",
    lines,
    options: ["بازش کن", "بسوزان"],
    question: "حالا چه؟",
  });
};

it("refuses to approve a language that misses a line of a shot", () => {
  writeEnglishTwoLines();
  const shot = findScript(db, episodeId)?.scenes[0]?.shots[0];
  if (!shot) {
    throw new Error("No shot");
  }
  expect(shot.lines).toHaveLength(2);
  const first = { position: 0, shotId: shot.id, style: "calm", text: "یک نامه آمد." };
  const second = { position: 1, shotId: shot.id, style: "calm", text: "بازش کرد." };
  savePersianLines([first]);
  expect(() => {
    approveEpisodeVersion(db, episodeId, "fa");
  }).toThrow("missing");
  expect(findScriptVersion(db, episodeId, "fa")?.approvedAt).toBeNull();
  savePersianLines([first, second]);
  approveEpisodeVersion(db, episodeId, "fa");
  expect(findScriptVersion(db, episodeId, "fa")?.approvedAt).not.toBeNull();
});

it("does not fall back to the source text when a line of the other language is missing", () => {
  writeEnglishTwoLines();
  const shot = findScript(db, episodeId)?.scenes[0]?.shots[0];
  if (!shot) {
    throw new Error("No shot");
  }
  const first = { position: 0, shotId: shot.id, style: "calm", text: "یک نامه آمد." };
  const second = { position: 1, shotId: shot.id, style: "calm", text: "بازش کرد." };
  savePersianLines([first]);
  expect(() => findSpokenScript(db, episodeId, "fa")).toThrow("missing");
  savePersianLines([first, second]);
  const spoken = findSpokenScript(db, episodeId, "fa");
  expect(spoken?.scenes[0]?.shots[0]?.lines.map(({ text }) => text)).toEqual([
    "یک نامه آمد.",
    "بازش کرد.",
  ]);
});
