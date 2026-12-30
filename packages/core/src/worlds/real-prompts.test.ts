import { describe, expect, it } from "vitest";
import { characterIdSchema } from "@packages/db/characters/character-id";
import { placeIdSchema } from "@packages/db/places/place-id";
import type { Kind } from "@packages/db/worlds/worlds";
import { sheetPrompt } from "../characters/sheet-prompt";
import { changedPlacePrompt, placePrompt } from "../places/place-prompt";
import type { CastMember } from "../scripts/cast";
import { changePrompt, writePrompt, type StoryBrief } from "../scripts/script-prompt";
import { shotPrompt } from "../storyboard/prompts";
import { WORLDS } from "./worlds";

const DESCRIPTION = "A tall person, 40, with gray hair.\nWears: a red coat";
const PLACE = {
  description: "A small bakery with a wooden counter.",
  name: "bakery",
  world: "real",
} as const;

const member = (name: string, kind: Kind | null): CastMember => ({
  approvedAt: null,
  createdAt: new Date(0),
  description: DESCRIPTION,
  facePhoto: null,
  id: characterIdSchema.parse("00000000-0000-4000-8000-000000000000"),
  kind,
  looks: [],
  name,
  picture: null,
  voice: null,
  world: "real",
});

const PEOPLE = [member("Mina", "woman"), member("Arman", "man"), member("Sam", null)];

const BRIEF: StoryBrief = {
  cast: new Map(PEOPLE.map((person, index) => [`c${index + 1}`, person])),
  ending: "question",
  episodeNumber: 2,
  idea: "The bread is gone.",
  language: "en",
  maxSeconds: 180,
  minSeconds: 60,
  places: new Map([
    [
      "p1",
      {
        ...PLACE,
        changedFromId: null,
        id: placeIdSchema.parse("00000000-0000-4000-8000-000000000001"),
      },
    ],
  ]),
  title: "Morning",
  world: WORLDS.real,
};

const SCRIPT = { hook: "Gone", looks: [], options: [], places: [], question: "Who?", scenes: [] };

const shot = (names: string[]) => ({
  names,
  picture: "A wide shot from the door.",
  place: PLACE.name,
  time: "early morning",
  world: WORLDS.real,
});

/** A story in the real world has to come out exactly as it did before worlds. */
describe("prompts of the real world", () => {
  it.each(PEOPLE)("draws the identity sheet of $name", (person) => {
    expect(sheetPrompt(WORLDS.real, person)).toMatchSnapshot();
  });

  it("draws an outfit sheet", () => {
    expect(sheetPrompt(WORLDS.real, member("Mina", "woman"), "A green coat")).toMatchSnapshot();
  });

  it("draws a place, before and after a change", () => {
    expect(placePrompt(WORLDS.real, PLACE)).toMatchSnapshot();
    expect(changedPlacePrompt(WORLDS.real, PLACE)).toMatchSnapshot();
  });

  it.each([[[]], [["Mina"]], [["Mina", "Arman"]]])("draws a shot with %j", (names) => {
    expect(shotPrompt(shot(names))).toMatchSnapshot();
  });

  it("asks for a script and for changes", () => {
    expect(writePrompt(BRIEF, null)).toMatchSnapshot();
    expect(changePrompt(BRIEF, SCRIPT, "Shorter")).toMatchSnapshot();
  });
});
