import type { PersonContent, ScriptContent } from "@packages/db/scripts/query";
import type { Cast } from "./cast";
import { MAX_LOOKS } from "./script-limits";

type LookContent = ScriptContent["looks"][number];

const peopleInPictures = ({ scenes }: ScriptContent): PersonContent[] =>
  scenes.flatMap(({ shots }) => shots).flatMap(({ characters }) => characters);

const isLookOf =
  ({ id, look }: PersonContent) =>
  ({ characterId, name }: LookContent): boolean =>
    characterId === id && name === look;

const findProblem = (cast: Cast, script: ScriptContent): string | undefined => {
  const { looks } = script;
  const nameOf = (id: LookContent["characterId"]): string =>
    [...cast.values()].find((member) => member.id === id)?.name ?? "";

  for (const [index, { characterId, name, outfit }] of looks.entries()) {
    if (looks.slice(0, index).some(isLookOf({ id: characterId, look: name }))) {
      return `Two looks of ${nameOf(characterId)} have the name "${name}"`;
    }
    if (outfit === "") {
      return `The new look "${name}" has no outfit`;
    }
  }
  const unknown = peopleInPictures(script).find(
    (person) => person.look !== null && !looks.some(isLookOf(person)),
  );
  if (unknown) {
    return `"${unknown.look}" is not a look of ${nameOf(unknown.id)}`;
  }
  return looks.length > MAX_LOOKS ? `A script has at most ${MAX_LOOKS} looks` : undefined;
};

/** Lists the looks of the library that a script uses before its new ones. An unused one is dropped. */
export const resolveLooks = (cast: Cast, script: ScriptContent): ScriptContent => {
  const members = [...cast.values()];
  const library = members.flatMap(({ id, looks }) =>
    looks.map(({ id: lookId, name, outfit }) => ({ characterId: id, lookId, name, outfit })),
  );
  const people = peopleInPictures(script);
  const isUsed = (look: LookContent): boolean => people.some((person) => isLookOf(person)(look));
  const proposals = script.looks.filter(
    ({ characterId, name }) => !library.some(isLookOf({ id: characterId, look: name })),
  );

  const resolved = { ...script, looks: [...library, ...proposals].filter(isUsed) };
  const problem = findProblem(cast, resolved);
  if (problem) {
    throw new Error(`The script cannot be used. ${problem}`);
  }
  return resolved;
};
