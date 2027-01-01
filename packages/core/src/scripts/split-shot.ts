import type { CharacterId } from "@packages/db/characters/character-id";
import type {
  LineContent,
  SavedShot,
  Script,
  ScriptContent,
  ShotContent,
} from "@packages/db/scripts/query";
import type { ShotId } from "@packages/db/scripts/script-id";
import { SHOT_GONE } from "../problem";
import { speakerTurns } from "./speaker-turns";

type Scenes = ScriptContent["scenes"];

const SIDES = { center: 0.5, left: 0.28, right: 0.72 } as const;
const SIDE_WORDS = Object.keys(SIDES).join("|");

/** What a split changes about the shot, and what the agent still has to do. */
export interface SplitResult {
  /** How many shots the shot became, in order. */
  count: number;
  /** The new picture text of each turn is wanted, because the picture is drawn again. */
  needsPictures: boolean;
  scenes: Scenes;
  /** Zero-based place of the first new shot among all the shots of the script. */
  firstIndex: number;
}

const contentOf = ({ id: _id, ...shot }: SavedShot): ShotContent => shot;

const flatShots = (script: Script): SavedShot[] => script.scenes.flatMap(({ shots }) => shots);

/** Where a person stands, from the words "Name (left)" of the picture, or from their order. */
const sideOf = (
  { characters, picture }: Pick<SavedShot, "characters" | "picture">,
  speaker: CharacterId,
  name: string,
): number => {
  const said = new RegExp(`${escape(name)}\\s*\\((${SIDE_WORDS})\\)`, "i").exec(picture)?.[1];
  if (said !== undefined) {
    return SIDES[said.toLowerCase() as keyof typeof SIDES];
  }
  const index = characters.findIndex(({ id }) => id === speaker);
  const count = Math.max(characters.length, 2);
  return Number(((Math.max(index, 0) + 0.5) / count).toFixed(2));
};

const escape = (text: string): string => text.replaceAll(/[$()*+.?[\\\]^{|}]/g, String.raw`\$&`);

interface TurnShotOptions {
  index: number;
  names: ReadonlyMap<CharacterId, string>;
  pictures: readonly string[] | undefined;
  reuse: number | null;
  shot: SavedShot;
  turn: readonly LineContent[];
}

const turnShot = ({ index, names, pictures, reuse, shot, turn }: TurnShotOptions): ShotContent => {
  const [first] = turn;
  const speaker = first?.speaker ?? null;
  const base = {
    ...contentOf(shot),
    lines: turn,
    movement: "",
    onScreen: null,
    reusePictureOf: reuse,
    sfx: index === 0 ? shot.sfx : ("none" as const),
  };
  if (pictures) {
    return {
      ...base,
      cropX: null,
      cropY: null,
      cropZoom: null,
      framing: "wide",
      picture: pictures[index] ?? shot.picture,
    };
  }
  if (speaker === null) {
    return base;
  }
  return {
    ...base,
    cropX: sideOf(shot, speaker, names.get(speaker) ?? ""),
    cropY: null,
    cropZoom: null,
    framing: "closeup",
  };
};

/**
 * Cuts one shot into a shot for each speaker turn. Without new pictures each turn crops a close-up
 * of its speaker from the picture of the shot, which then stays as it is. With one new picture text
 * for each turn, the turns are drawn again. All the other shots keep their places and their reused
 * pictures.
 */
export const splitShotByTurns = (
  script: Script,
  shotId: ShotId,
  names: ReadonlyMap<CharacterId, string>,
  pictures?: readonly string[],
): SplitResult => {
  const shots = flatShots(script);
  const target = shots.findIndex(({ id }) => id === shotId);
  const found = shots[target];
  if (!found) {
    throw new Error(SHOT_GONE);
  }
  const turns = speakerTurns(found.lines);
  if (turns.length < 2) {
    throw new Error("This shot has one speaker turn only, so there is nothing to split");
  }
  if (pictures && pictures.length !== turns.length) {
    throw new Error(`Give one picture text for each of the ${String(turns.length)} turns, or none`);
  }
  const moved = (index: number | null): number | null => {
    if (index === null || index <= target) {
      return index;
    }
    return index + turns.length - 1;
  };
  const original = moved(found.reusePictureOf);
  const scenes = script.scenes.map(
    ({ flashbackCaption, isFlashback, place: where, positions, shots: inScene, time }) => ({
      flashbackCaption,
      isFlashback,
      place: where,
      positions,
      shots: inScene.flatMap((shot): ShotContent[] => {
        if (shot.id !== shotId) {
          return [{ ...contentOf(shot), reusePictureOf: moved(shot.reusePictureOf) }];
        }
        return turns.map((turn, index) =>
          turnShot({
            index,
            names,
            pictures,
            reuse: pictures ? null : (original ?? (index === 0 ? null : target)),
            shot,
            turn,
          }),
        );
      }),
      time,
    }),
  );
  return { count: turns.length, firstIndex: target, needsPictures: pictures !== undefined, scenes };
};
