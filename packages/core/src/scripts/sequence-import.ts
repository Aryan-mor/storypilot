import { z } from "zod";
import type { CharacterId } from "@packages/db/characters/character-id";
import { EPISODE_ENDINGS } from "@packages/db/scripts/endings";
import { MOTIONS } from "@packages/db/scripts/motions";
import type { LineContent, ScriptContent, ShotContent } from "@packages/db/scripts/query";
import { SFX_KINDS } from "@packages/db/scripts/style-enums";
import { MAX_TAKE_SECONDS } from "@packages/local-video/take-format";
import {
  checkFixedPositions,
  checkTalkingPicture,
  splitSequenceDuration,
  type ScreenPosition,
} from "../takes/take-continuity";
import { TEXT_LENGTHS } from "./script-limits";

const SCREEN_POSITIONS = ["left", "center", "right"] as const satisfies readonly ScreenPosition[];

const sequenceLineSchema = z.object({
  en: z.string().trim().min(1),
  endSec: z.number().nonnegative(),
  estSeconds: z.number().positive().optional(),
  fa: z.string().trim().optional(),
  lineId: z.string().trim().min(1),
  onScreen: z.boolean().default(true),
  speaker: z.string().trim().min(1),
  startSec: z.number().nonnegative(),
  style: z.string().trim().min(1).max(TEXT_LENGTHS.style),
  voice: z.string().trim().optional(),
});

const sequenceCharacterSchema = z.object({
  clothes: z.string().trim().default(""),
  hairAndMakeup: z.string().trim().default(""),
  lookName: z.string().trim().nullable().default(null),
  name: z.string().trim().min(1),
  position: z.enum(SCREEN_POSITIONS),
});

const sequenceVehicleSchema = z.object({
  description: z.string().trim().min(1),
  position: z.string().trim().min(1),
  streetWidthNote: z.string().trim().optional(),
  vehicleId: z.string().trim().min(1),
});

const sequenceBeatSchema = z.object({
  action: z.string().trim().min(1),
  endSec: z.number().nonnegative(),
  silentOnly: z.boolean().default(false),
  startSec: z.number().nonnegative(),
});

export const sequenceItemSchema = z.object({
  actionBeats: z.array(sequenceBeatSchema).default([]),
  cameraFraming: z.string().trim().default(""),
  characters: z.array(sequenceCharacterSchema).default([]),
  cutReason: z.string().trim().optional(),
  durationSec: z.number().positive(),
  isFlashback: z.boolean().default(false),
  lines: z.array(sequenceLineSchema).default([]),
  location: z.string().trim().min(1),
  motion: z.enum(MOTIONS).default("static"),
  outsideLight: z.enum(["day", "night"]).default("day"),
  sequenceId: z.string().trim().min(1),
  sfx: z.enum(SFX_KINDS).default("none"),
  startFrame: z.string().trim().min(1),
  storyDay: z.string().trim().default(""),
  storyline: z.string().trim().default(""),
  timeCaption: z.string().trim().default(""),
  turnOrHook: z.string().trim().optional(),
  vehicles: z.array(sequenceVehicleSchema).default([]),
});

export const sequenceScriptSchema = z.object({
  continuityBible: z
    .object({
      newPlaces: z
        .array(
          z.object({
            description: z.string().trim().min(1),
            name: z.string().trim().min(1),
          }),
        )
        .default([]),
      outfitsByDay: z
        .array(
          z.object({
            character: z.string().trim().min(1),
            clothes: z.string().trim().default(""),
            dayId: z.string().trim().min(1),
            hairAndMakeup: z.string().trim().default(""),
            lookName: z.string().trim().min(1),
          }),
        )
        .default([]),
      storyDays: z
        .array(
          z.object({
            dayId: z.string().trim().min(1),
            label: z.string().trim().default(""),
            timeline: z.string().trim().default(""),
            weatherAndLight: z.string().trim().default(""),
          }),
        )
        .default([]),
      vehicles: z
        .array(
          z.object({
            color: z.string().trim().default(""),
            makeModel: z.string().trim().default(""),
            notes: z.string().trim().default(""),
            owner: z.string().trim().default(""),
            vehicleId: z.string().trim().min(1),
          }),
        )
        .default([]),
      voices: z.record(z.string(), z.string()).default({}),
    })
    .default({ newPlaces: [], outfitsByDay: [], storyDays: [], vehicles: [], voices: {} }),
  meta: z.object({
    closingCtaEn: z.string().trim().optional(),
    closingCtaFa: z.string().trim().optional(),
    ending: z.enum(EPISODE_ENDINGS).default("to_be_continued"),
    hook: z.string().trim().min(1).max(TEXT_LENGTHS.hook),
    hookFa: z.string().trim().optional(),
    teaser: z.string().trim().max(TEXT_LENGTHS.teaser).default(""),
    teaserFa: z.string().trim().optional(),
  }),
  sequences: z.array(sequenceItemSchema).min(1),
});

export type SequenceScript = z.infer<typeof sequenceScriptSchema>;
export type SequenceItem = z.infer<typeof sequenceItemSchema>;
export type SequenceLine = z.infer<typeof sequenceLineSchema>;

export interface PlannedSequenceClip {
  clipIndex: number;
  durationSec: number;
  isChained: boolean;
  lineIds: string[];
  sequenceId: string;
  shotIndex: number;
}

export interface ConvertedSequenceScript {
  clips: PlannedSequenceClip[];
  ctaLine: SequenceLine | null;
  persianLines: { position: number; shotIndex: number; style: string; text: string }[];
  script: ScriptContent;
}

/** The closing sequence with the call to action. */
export const isCtaSequence = (seq: SequenceItem): boolean =>
  seq.storyline.toUpperCase() === "CTA" ||
  seq.storyDay.toUpperCase() === "CTA" ||
  seq.sequenceId.toUpperCase() === "S_CTA";

const framingFromText = (text: string): "closeup" | "insert" | "medium" | "wide" => {
  const lower = text.toLowerCase();
  if (lower.includes("extreme close-up") || lower.includes("insert")) {
    return "insert";
  }
  if (lower.includes("close-up") || lower.includes("closeup")) {
    return "closeup";
  }
  if (lower.includes("medium")) {
    return "medium";
  }
  return "wide";
};

const clipPictureOf = (seq: SequenceItem): string => {
  const parts: string[] = [];
  if (seq.cameraFraming) {
    parts.push(seq.cameraFraming);
  }
  parts.push(seq.startFrame);
  if (seq.characters.length > 0) {
    const pos = seq.characters.map((c) => `${c.name} (${c.position})`).join(", ");
    parts.push(`Positions: ${pos}.`);
  }
  const joined = parts.join(" ").trim();
  return joined.length <= TEXT_LENGTHS.picture ? joined : joined.slice(0, TEXT_LENGTHS.picture);
};

const splitLinesIntoClips = (
  seq: SequenceItem,
  maxSeconds: number,
): { durationSec: number; lines: SequenceLine[] }[] => {
  if (seq.durationSec <= maxSeconds) {
    return [{ durationSec: seq.durationSec, lines: seq.lines }];
  }
  if (seq.lines.length === 0) {
    return splitSequenceDuration(seq.durationSec, maxSeconds).map((durationSec) => ({
      durationSec,
      lines: [],
    }));
  }
  const chunks: { durationSec: number; lines: SequenceLine[] }[] = [];
  let current: SequenceLine[] = [];
  let windowStart = 0;
  for (let i = 0; i < seq.lines.length; i += 1) {
    const line = seq.lines[i];
    if (!line) {
      continue;
    }
    const nextLine = seq.lines[i + 1];
    const windowEnd = nextLine ? (line.endSec + nextLine.startSec) / 2 : seq.durationSec;
    const span = windowEnd - windowStart;
    if (current.length > 0 && span > maxSeconds) {
      const prev = current.at(-1);
      const cutAt = prev ? (prev.endSec + line.startSec) / 2 : line.startSec;
      chunks.push({
        durationSec: Number((cutAt - windowStart).toFixed(3)),
        lines: current,
      });
      current = [line];
      windowStart = cutAt;
    } else {
      current.push(line);
    }
  }
  if (current.length > 0) {
    chunks.push({
      durationSec: Number((seq.durationSec - windowStart).toFixed(3)),
      lines: current,
    });
  }
  // If a single line group still exceeded maxSeconds, clamp duration to balanced pieces.
  return chunks.flatMap((chunk) =>
    chunk.durationSec <= maxSeconds || chunk.lines.length > 0
      ? [chunk]
      : splitSequenceDuration(chunk.durationSec, maxSeconds).map((durationSec) => ({
          durationSec,
          lines: [],
        })),
  );
};

/**
 * Validates sequence continuity rules (fixed left/right positions, no talking clip starting on
 * a kiss/closed-mouth pose) and converts a sequence-based script into StoryPilot's ScriptContent.
 * Sequences longer than `maxTakeSeconds` split into chained shots sharing the same picture.
 */
export const convertSequenceScript = (
  input: SequenceScript,
  resolveCharacterId: (name: string) => CharacterId,
  options: { maxTakeSeconds?: number } = {},
): ConvertedSequenceScript => {
  const maxSeconds = options.maxTakeSeconds ?? MAX_TAKE_SECONDS;
  const ctaSeq = input.sequences.find(isCtaSequence) ?? null;
  const bodySequences = input.sequences.filter((seq) => !isCtaSequence(seq));
  if (bodySequences.length === 0) {
    throw new Error("A sequence script needs at least one non-CTA sequence");
  }

  for (const seq of bodySequences) {
    if (seq.lines.some((line) => line.onScreen)) {
      const problem = checkTalkingPicture(seq.startFrame);
      if (problem) {
        throw new Error(`${seq.sequenceId}: ${problem}`);
      }
    }
  }

  // Group consecutive sequences at the same location + storyDay to verify fixed left/right positions.
  const positionShots: {
    characters: { name: string; position: ScreenPosition }[];
    groupKey: string;
    sequenceId: string;
  }[] = [];
  let groupIndex = 0;
  let lastKey = "";
  for (const seq of bodySequences) {
    const key = `${seq.storyDay}|${seq.location}`;
    if (key !== lastKey) {
      groupIndex += 1;
      lastKey = key;
    }
    positionShots.push({
      characters: seq.characters.map(({ name, position }) => ({ name, position })),
      groupKey: String(groupIndex),
      sequenceId: seq.sequenceId,
    });
  }
  const posIssues = checkFixedPositions(positionShots);
  if (posIssues.length > 0) {
    const first = posIssues[0];
    throw new Error(
      `Fixed screen position violated in ${first?.sequenceId ?? "sequence"}: ${first?.character ?? ""} moved from ${first?.from ?? ""} to ${first?.to ?? ""}`,
    );
  }

  const dayLight = new Map(
    input.continuityBible.storyDays.map((day) => [day.dayId, day.weatherAndLight]),
  );
  const looksByKey = new Map<string, { characterId: CharacterId; name: string; outfit: string }>();
  for (const outfit of input.continuityBible.outfitsByDay) {
    const characterId = resolveCharacterId(outfit.character);
    const key = `${characterId}|${outfit.lookName}`;
    if (!looksByKey.has(key)) {
      const combined = [outfit.clothes, outfit.hairAndMakeup].filter(Boolean).join(" ").trim();
      looksByKey.set(key, {
        characterId,
        name: outfit.lookName,
        outfit: combined.slice(0, TEXT_LENGTHS.outfit),
      });
    }
  }

  const scenes: ScriptContent["scenes"][number][] = [];
  const clips: PlannedSequenceClip[] = [];
  const persianLines: ConvertedSequenceScript["persianLines"] = [];
  let shotIndex = 0;

  for (const seq of bodySequences) {
    const picture = clipPictureOf(seq);
    const framing = framingFromText(seq.cameraFraming);
    const characters = seq.characters.map((char) => {
      const id = resolveCharacterId(char.name);
      const look = char.lookName;
      if (look !== null) {
        const key = `${id}|${look}`;
        if (!looksByKey.has(key)) {
          const combined = [char.clothes, char.hairAndMakeup].filter(Boolean).join(" ").trim();
          looksByKey.set(key, {
            characterId: id,
            name: look,
            outfit: combined.slice(0, TEXT_LENGTHS.outfit),
          });
        }
      }
      return { id, look };
    });

    const split = splitLinesIntoClips(seq, maxSeconds);
    const shots: ShotContent[] = [];
    const baseShotIndex = shotIndex;
    for (let clipIdx = 0; clipIdx < split.length; clipIdx += 1) {
      const piece = split[clipIdx];
      if (!piece) {
        continue;
      }
      const lines: LineContent[] = piece.lines.map((line, linePos) => {
        const isNarrator = line.speaker.toLowerCase() === "narrator";
        if (line.fa && line.fa.trim() !== "") {
          persianLines.push({
            position: linePos,
            shotIndex,
            style: line.style,
            text: line.fa.trim(),
          });
        }
        return {
          speaker: isNarrator ? null : resolveCharacterId(line.speaker),
          style: line.style,
          text: line.en,
        };
      });
      shots.push({
        characters,
        flashbackCaption: seq.isFlashback ? seq.timeCaption : "",
        framing,
        isFlashback: seq.isFlashback,
        lines,
        motion: seq.motion,
        picture,
        reusePictureOf: clipIdx > 0 ? baseShotIndex : null,
        sfx: clipIdx === 0 ? seq.sfx : "none",
      });
      clips.push({
        clipIndex: clipIdx,
        durationSec: piece.durationSec,
        isChained: clipIdx > 0,
        lineIds: piece.lines.map((line) => line.lineId),
        sequenceId: seq.sequenceId,
        shotIndex,
      });
      shotIndex += 1;
    }

    const dayWeather = dayLight.get(seq.storyDay)?.trim() ?? "";
    const time = (dayWeather !== "" ? dayWeather : `${seq.outsideLight} outside`).slice(
      0,
      TEXT_LENGTHS.time,
    );

    scenes.push({
      flashbackCaption: seq.isFlashback ? seq.timeCaption : "",
      isFlashback: seq.isFlashback,
      place: seq.location,
      shots,
      time,
    });
  }

  const script: ScriptContent = {
    ending: input.meta.ending,
    hook: input.meta.hook,
    looks: [...looksByKey.values()],
    options: [],
    places: input.continuityBible.newPlaces.map((place) => ({
      description: place.description.slice(0, TEXT_LENGTHS.placeDescription),
      name: place.name.slice(0, TEXT_LENGTHS.placeName),
    })),
    question: "",
    scenes,
    teaser: input.meta.teaser,
  };

  return {
    clips,
    ctaLine: ctaSeq?.lines[0] ?? null,
    persianLines,
    script,
  };
};
