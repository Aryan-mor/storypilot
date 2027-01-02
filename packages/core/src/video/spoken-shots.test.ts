import { randomUUID } from "node:crypto";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { approveIdentity, saveIdentity } from "@packages/db/characters/query";
import { closeDatabase } from "@packages/db/database";
import { pictureNameSchema } from "@packages/db/pictures/picture-name";
import { findScript } from "@packages/db/scripts/query";
import { createTestEpisode, testShot, type TestEpisode } from "../takes/test-episode";
import { spokenShots, spokenWords } from "./spoken-shots";

let env: TestEpisode;

beforeEach(() => {
  env = createTestEpisode();
});

afterEach(() => {
  closeDatabase(env.db);
});

const giveSheet = (id: TestEpisode["ida"]["id"]) => {
  const sheet = pictureNameSchema.parse(`${randomUUID()}.png`);
  saveIdentity(env.db, id, sheet);
  approveIdentity(env.db, id, sheet);
  return sheet;
};

const read = () => {
  const script = findScript(env.db, env.episode.id);
  return script ? spokenShots(env.db, env.episode.id, script, "pictures") : [];
};

it("gives each shot its speakers and everybody of its scene with their sheets", () => {
  const ida = giveSheet(env.ida.id);
  env.save(
    testShot("Ida at the counter", [env.ida], env.ida, null),
    testShot("Tom at the door", [env.tom], env.tom),
  );

  const [first, second] = read();

  expect(first?.speakers).toEqual([env.ida.id, null]);
  expect(second?.speakers).toEqual([env.tom.id]);
  expect(first?.people).toEqual([
    { id: env.ida.id, sheets: [path.join("pictures", ida)] },
    { id: env.tom.id, sheets: [] },
  ]);
  expect(second?.people).toEqual(first?.people);
});

it("has other words once a character gets another sheet", () => {
  env.save(testShot("Ida at the counter", [env.ida], env.ida));
  giveSheet(env.ida.id);
  const before = spokenWords(read());

  giveSheet(env.ida.id);

  expect(spokenWords(read())).not.toEqual(before);
});
