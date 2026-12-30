import { expect, it } from "vitest";
import { LANGUAGES } from "@packages/db/episodes/languages";
import { EPISODE_ENDINGS } from "@packages/db/scripts/endings";
import { WORLDS } from "../worlds/worlds";
import { scriptGuide, writePrompt, type StoryBrief } from "./script-prompt";

const BRIEF: StoryBrief = {
  cast: new Map(),
  ending: "question",
  episodeNumber: 1,
  idea: "A letter",
  language: "en",
  maxSeconds: 180,
  minSeconds: 60,
  places: new Map(),
  title: "Letter",
  world: WORLDS.real,
};

/** The two lines that name the language or the style of one story. */
const OF_ONE_STORY = /Everything else is in English|^- picture describes one/;

const rulesAndChecks = (prompt: string): string[] =>
  prompt
    .slice(prompt.indexOf("Rules for the story:"), prompt.indexOf("Answer with the complete"))
    .split("\n")
    .filter((line) => line !== "" && !OF_ONE_STORY.test(line));

it.each(EPISODE_ENDINGS)("gives an agent the rules and checks of a %s ending", (ending) => {
  const guide = scriptGuide().split("\n");
  for (const language of LANGUAGES) {
    const lines = rulesAndChecks(writePrompt({ ...BRIEF, ending, language }, null));
    expect(lines.length).toBeGreaterThan(30);
    expect(lines.filter((line) => !guide.includes(line))).toEqual([]);
  }
});
