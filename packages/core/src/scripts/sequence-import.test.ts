import { afterEach, describe, expect, it } from "vitest";
import { characterIdSchema } from "@packages/db/characters/character-id";
import { closeDatabase } from "@packages/db/database";
import { runCommand } from "../commands";
import { createTestEpisode } from "../takes/test-episode";
import { convertSequenceScript, sequenceScriptSchema } from "./sequence-import";

const OLIVIA = characterIdSchema.parse("11111111-1111-4111-8111-111111111111");
const DAMON = characterIdSchema.parse("22222222-2222-4222-8222-222222222222");
const VICTORIA = characterIdSchema.parse("33333333-3333-4333-8333-333333333333");

const IDS = new Map([
  ["olivia", OLIVIA],
  ["damon", DAMON],
  ["victoria", VICTORIA],
]);
const resolveId = (name: string) => {
  const id = IDS.get(name.toLowerCase());
  if (!id) {
    throw new Error(`Unknown ${name}`);
  }
  return id;
};

const baseMeta = {
  ending: "to_be_continued" as const,
  hook: "She came back.",
  teaser: "What happens next?",
};

describe("sequence-import", () => {
  it("splits sequences over maxTakeSeconds into chained shots sharing the same picture", () => {
    const parsed = sequenceScriptSchema.parse({
      meta: baseMeta,
      sequences: [
        {
          cameraFraming: "Medium shot",
          characters: [
            { lookName: "Everyday", name: "Olivia", position: "left" },
            { lookName: "Formal", name: "Damon", position: "right" },
          ],
          durationSec: 12.5,
          isFlashback: true,
          lines: [
            {
              en: "Don't wait up.",
              endSec: 4.5,
              fa: "منتظرم نمون.",
              lineId: "S04-L1",
              onScreen: true,
              speaker: "Damon",
              startSec: 1.0,
              style: "rushed",
            },
            {
              en: "You said that yesterday.",
              endSec: 8.5,
              fa: "دیروز هم گفتی.",
              lineId: "S04-L2",
              onScreen: true,
              speaker: "Olivia",
              startSec: 5.0,
              style: "hurt",
            },
            {
              en: "Tomorrow I'm all yours.",
              endSec: 12.0,
              fa: "فردا مال توئه.",
              lineId: "S04-L3",
              onScreen: true,
              speaker: "Damon",
              startSec: 9.0,
              style: "warm",
            },
          ],
          location: "Living room",
          motion: "static",
          outsideLight: "night",
          sequenceId: "S04",
          startFrame: "Olivia and Damon stand apart in warm lamplight, both faces clear.",
          storyDay: "Day B",
          timeCaption: "4 YEARS EARLIER",
        },
        {
          durationSec: 5.5,
          lines: [],
          location: "Exterior",
          motion: "push_in",
          outsideLight: "night",
          sequenceId: "S11",
          startFrame: "Victoria presses her lips firmly onto Damon's in a passionate kiss.",
          storyDay: "Day B",
        },
        {
          durationSec: 6.5,
          lines: [
            {
              en: "Follow for part two.",
              endSec: 5.8,
              fa: "فالو کن.",
              lineId: "S_CTA-L1",
              onScreen: false,
              speaker: "Narrator",
              startSec: 1.4,
              style: "low",
            },
          ],
          location: "Exterior",
          sequenceId: "S_CTA",
          startFrame: "Blurred cliffhanger frame.",
          storyDay: "CTA",
          storyline: "CTA",
        },
      ],
    });

    const converted = convertSequenceScript(parsed, resolveId, { maxTakeSeconds: 10 });
    expect(converted.clips).toHaveLength(3);
    expect(converted.clips[0]).toMatchObject({
      isChained: false,
      lineIds: ["S04-L1", "S04-L2"],
      sequenceId: "S04",
      shotIndex: 0,
    });
    expect(converted.clips[1]).toMatchObject({
      isChained: true,
      lineIds: ["S04-L3"],
      sequenceId: "S04",
      shotIndex: 1,
    });
    expect(converted.clips[2]).toMatchObject({
      isChained: false,
      lineIds: [],
      sequenceId: "S11",
      shotIndex: 2,
    });
    const shots = converted.script.scenes.flatMap((scene) => scene.shots);
    expect(shots[1]?.reusePictureOf).toBe(0);
    expect(shots[2]?.lines).toEqual([]);
    expect(converted.ctaLine?.lineId).toBe("S_CTA-L1");
    expect(converted.persianLines).toHaveLength(3);
  });

  it("rejects a talking sequence whose start frame is a kiss or closed-mouth pose", () => {
    const parsed = sequenceScriptSchema.parse({
      meta: baseMeta,
      sequences: [
        {
          characters: [
            { name: "Victoria", position: "left" },
            { name: "Damon", position: "right" },
          ],
          durationSec: 5.5,
          lines: [
            {
              en: "Stay.",
              endSec: 3.0,
              lineId: "L1",
              onScreen: true,
              speaker: "Victoria",
              startSec: 1.0,
              style: "soft",
            },
          ],
          location: "Steps",
          sequenceId: "S10",
          startFrame: "Victoria and Damon in a passionate kiss on the steps.",
        },
      ],
    });
    expect(() => convertSequenceScript(parsed, resolveId)).toThrow(/kissing/i);
  });

  it("rejects characters swapping left/right positions inside the same continuous block", () => {
    const parsed = sequenceScriptSchema.parse({
      meta: baseMeta,
      sequences: [
        {
          characters: [
            { name: "Olivia", position: "left" },
            { name: "Victoria", position: "right" },
          ],
          durationSec: 5,
          location: "Door",
          sequenceId: "S01",
          startFrame: "Olivia left, Victoria right.",
          storyDay: "Day A",
        },
        {
          characters: [
            { name: "Victoria", position: "left" },
            { name: "Olivia", position: "right" },
          ],
          durationSec: 5,
          location: "Door",
          sequenceId: "S02",
          startFrame: "Victoria left, Olivia right.",
          storyDay: "Day A",
        },
      ],
    });
    expect(() => convertSequenceScript(parsed, resolveId)).toThrow(/position/i);
  });
});

describe("scripts.importSequences command", () => {
  const envs: ReturnType<typeof createTestEpisode>[] = [];
  afterEach(() => {
    for (const env of envs.splice(0)) {
      closeDatabase(env.db);
    }
  });

  it("saves a sequence script through StoryPilot's command path", () => {
    const env = createTestEpisode();
    envs.push(env);

    const result = runCommand({ db: env.db }, "scripts.importSequences", {
      episodeId: env.episode.id,
      idea: "Test fast ep 1",
      sequenceScript: {
        continuityBible: {
          newPlaces: [{ description: "A mansion porch", name: "Exterior" }],
        },
        meta: baseMeta,
        sequences: [
          {
            characters: [{ name: env.ida.name, position: "center" }],
            durationSec: 5,
            lines: [],
            location: "Exterior",
            sequenceId: "S01",
            startFrame: `${env.ida.name} stands in the rain.`,
            storyDay: "Day A",
          },
        ],
      },
    });
    expect(result).toMatchObject({
      ok: true,
      value: {
        clips: [{ clipIndex: 0, isChained: false, lineIds: [], sequenceId: "S01", shotIndex: 0 }],
        script: {
          scenes: [{ shots: [{ lines: [] }] }],
        },
      },
    });
  });
});
