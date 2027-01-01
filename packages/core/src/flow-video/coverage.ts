import type { ShotId } from "@packages/db/scripts/script-id";

const GONE = "Its shots are not in the script any more. Choose them again";
const APART = "Its shots do not follow each other in the script";
const OVERLAP = "Its shots are before or inside those of the scene before it";

/**
 * Why each scene cannot stand for its shots, or null. A scene covers shots that follow each other,
 * and the scenes come in the order of the script.
 */
export const coverageProblems = (
  script: readonly ShotId[],
  scenes: readonly { shotIds: readonly ShotId[] }[],
): (string | null)[] => {
  let taken = -1;
  return scenes.map(({ shotIds }) => {
    const places = shotIds.map((id) => script.indexOf(id));
    const [first = -1] = places;
    if (first < 0 || places.includes(-1)) {
      return GONE;
    }
    if (places.some((place, index) => place !== first + index)) {
      return APART;
    }
    if (first <= taken) {
      return OVERLAP;
    }
    taken = first + places.length - 1;
    return null;
  });
};
