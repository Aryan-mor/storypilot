import type { CharacterId } from "@packages/db/characters/character-id";
import type { SavedShot, Script } from "@packages/db/scripts/query";
import type { ShotId } from "@packages/db/scripts/script-id";
import { visibleSpeakers } from "../takes/shot-kind";
import { sameWords } from "./same-words";
import { speakerTurns } from "./speaker-turns";

export const COVERAGE_ISSUES = ["no-establishing-shot", "two-speakers"] as const;

export type CoverageIssueCode = (typeof COVERAGE_ISSUES)[number];

export interface CoverageIssue {
  code: CoverageIssueCode;
  message: string;
}

export interface ShotCoverage {
  /** A new place or time opens here, so the finished video dips to black. */
  isNewPlace: boolean;
  issues: CoverageIssue[];
  /** The people who speak in the shot, in order, by name. */
  speakers: string[];
  shotId: ShotId;
  /** Zero-based place among all the shots. */
  shot: number;
  turns: number;
}

const NOT_WIDE = /\b(?:close-up|closeup|medium|over[- ]the[- ]shoulder|insert|detail)\b/i;

const isEstablishing = ({ framing, picture }: Pick<SavedShot, "framing" | "picture">): boolean =>
  framing === "wide" && !NOT_WIDE.test(picture);

const issuesOf = (
  shot: SavedShot,
  names: ReadonlyMap<CharacterId, string>,
  isNewPlace: boolean,
  isFirst: boolean,
): CoverageIssue[] => {
  const seen = visibleSpeakers(shot).map((id) => names.get(id) ?? "someone");
  return [
    ...(seen.length > 1
      ? [
          {
            code: "two-speakers" as const,
            message: `${seen.join(" and ")} speak in the same shot. Cut on every speaker change with scripts_splitShotBySpeaker.`,
          },
        ]
      : []),
    ...(isNewPlace && !isFirst && !isEstablishing(shot)
      ? [
          {
            code: "no-establishing-shot" as const,
            message:
              "A new place or time opens on a shot that is not wide. Add a wide establishing shot before it (scripts_save with the new shot), or make this one wide.",
          },
        ]
      : []),
  ];
};

/**
 * How well the shots of a script follow the dialogue coverage rules: one speaker turn for each
 * shot, and a wide establishing shot where a new place or a new time opens. The first shot of the
 * episode is a cold open and may start close.
 */
export const reviewCoverage = (
  { scenes }: Pick<Script, "scenes">,
  names: ReadonlyMap<CharacterId, string>,
): ShotCoverage[] => {
  let shot = -1;
  let previous: Script["scenes"][number] | undefined;
  return scenes.flatMap((scene) => {
    const isNewPlace =
      previous !== undefined &&
      (!sameWords(previous.place, scene.place) || !sameWords(previous.time, scene.time));
    previous = scene;
    return scene.shots.map((saved, index) => {
      shot += 1;
      const opens = isNewPlace && index === 0;
      return {
        isNewPlace: opens,
        issues: issuesOf(saved, names, opens, shot === 0),
        shot,
        shotId: saved.id,
        speakers: visibleSpeakers(saved).map((id) => names.get(id) ?? "someone"),
        turns: speakerTurns(saved.lines).length,
      };
    });
  });
};
