import type { Script, ScriptContent, ShotContent } from "@packages/db/scripts/query";

/**
 * Gives the shots of a new script what was chosen for the videos of the old one. A script is always
 * saved as a whole, and neither its writer nor an agent sends these choices along. A shot is the same
 * one while the words of its picture are.
 */
export const keepShotChoices = (before: Script | undefined, next: ScriptContent): ScriptContent => {
  const old = before?.scenes.flatMap(({ shots }) => shots) ?? [];

  const keep = (shot: ShotContent): ShotContent => {
    const index = old.findIndex(({ picture }) => picture === shot.picture);
    const [same] = index === -1 ? [] : old.splice(index, 1);
    if (!same) {
      return shot;
    }
    const { movement, onScreen, usesPicture } = same;
    const speaker = onScreen?.speaker ?? null;
    const isStillSpeaking = speaker === null || shot.lines.some((line) => line.speaker === speaker);
    return {
      ...shot,
      movement: shot.movement ?? movement,
      onScreen: shot.onScreen ?? (isStillSpeaking ? onScreen : null),
      usesPicture: shot.usesPicture ?? usesPicture,
    };
  };

  return {
    ...next,
    scenes: next.scenes.map((scene) => ({ ...scene, shots: scene.shots.map(keep) })),
  };
};
