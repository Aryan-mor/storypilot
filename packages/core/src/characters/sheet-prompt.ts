import type { Character } from "@packages/db/characters/table";
import type { Kind } from "@packages/db/worlds/worlds";
import { oneLine } from "../pictures/one-line";
import type { KindWords, World } from "../worlds/world";
import { kindWords } from "../worlds/worlds";

const PLAIN_CLOTHES = "a plain white T-shirt, dark blue jeans and white sneakers";

type Dressed = Pick<Character, "description"> & { kind?: Kind | null };

/**
 * How a character looks and what they wear on their own sheet. With a kind the outfit picture
 * decides, so the clothes that the description names are left out.
 */
export const dressOf = (world: World, { description, kind = null }: Dressed) =>
  kind
    ? {
        appearance: description.replace(/^Wears:[^\n]*/gm, "").trim(),
        clothes: kindWords(world, kind).clothes,
      }
    : {
        appearance: description,
        clothes: `the clothes that the appearance names, or else ${PLAIN_CLOTHES}`,
      };

const clothingLine = (sheet: World["sheet"], words: KindWords | undefined): string =>
  words
    ? sheet.lockedOutfit(words.clothes)
    : `Clothing: exactly the clothes that the character description names. When it names none: ${PLAIN_CLOTHES}.`;

type SheetSubject = Dressed & Pick<Character, "name">;

const openingLines = (
  world: World,
  character: SheetSubject,
  outfit: string | undefined,
): readonly string[] => {
  const { kind = null, name } = character;
  const { sheet } = world;
  const words = kind ? kindWords(world, kind) : undefined;
  const looks = [
    `Character description: ${dressOf(world, character).appearance}`,
    ...(words?.body ? [words.body] : []),
  ];
  if (outfit === undefined) {
    return [
      sheet.identityTitle(name),
      ...looks,
      ...(words?.bareBody ? [words.bareBody] : []),
      sheet.identityDetails,
      `${clothingLine(sheet, words)} Relaxed neutral A-pose.`,
    ];
  }
  return [
    sheet.outfitTitle(name),
    sheet.sameCharacter,
    ...looks,
    `Outfit: ${outfit}. Every view wears exactly this outfit, in place of the clothes in image 1 and in the description. Tattoos and marks the outfit covers stay hidden; marks on exposed skin stay visible exactly where they are.`,
  ];
};

/** The outfit sheet, or without an outfit the identity sheet that it is drawn from. */
export const sheetPrompt = (world: World, character: SheetSubject, outfit?: string): string =>
  oneLine([...openingLines(world, character, outfit), ...world.sheet.lines]);

/** Says which of the attached pictures shows the face. Short, because a prompt has its limit. */
export const withFacePhoto = (prompt: string, image: number): string =>
  oneLine([
    prompt,
    `Image ${image} is a photo of this person: show that same face in this art style, not prettier, plus what the description adds. Copy nothing else.`,
  ]);
