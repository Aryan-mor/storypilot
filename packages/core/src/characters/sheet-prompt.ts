import type { Character } from "@packages/db/characters/table";
import type { Kind, Subject } from "@packages/db/worlds/worlds";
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
        // Only an animal can have none.
        clothes: kindWords(world, kind).clothes || "nothing",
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

const POSES: Record<Subject, string> = {
  adult: "Relaxed neutral A-pose.",
  animal: "Natural standing pose.",
  child: "Relaxed neutral standing pose.",
};

const sheetOf = (world: World, subject: Subject): World["sheet"] =>
  subject === "adult" ? world.sheet : world.variants[subject].sheet;

const outfitLine = (subject: Subject, outfit: string): string => {
  const line = `Outfit: ${outfit}. Every view wears exactly this outfit, in place of the clothes in image 1 and in the description.`;
  return subject === "adult"
    ? `${line} Tattoos and marks the outfit covers stay hidden; marks on exposed skin stay visible exactly where they are.`
    : line;
};

const openingLines = (
  world: World,
  character: SheetSubject,
  outfit: string | undefined,
): readonly string[] => {
  const { kind = null, name } = character;
  const words = kind ? kindWords(world, kind) : undefined;
  const subject = words?.subject ?? "adult";
  const sheet = sheetOf(world, subject);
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
      `${clothingLine(sheet, words)} ${POSES[subject]}`,
      ...sheet.lines,
    ];
  }
  return [
    sheet.outfitTitle(name),
    sheet.sameCharacter,
    ...looks,
    outfitLine(subject, outfit),
    ...sheet.lines,
  ];
};

/** The outfit sheet, or without an outfit the identity sheet that it is drawn from. */
export const sheetPrompt = (world: World, character: SheetSubject, outfit?: string): string =>
  oneLine(openingLines(world, character, outfit));

/**
 * Points the locked outfit of a child's identity sheet at the outfit picture that goes with it
 * as image 1, as the outfit of an adult already does. Without that picture the words stay.
 */
export const withClothesPicture = (prompt: string): string =>
  prompt.replace(
    /Outfit \(locked\): the child wears exactly (.+?), the same in every view,/,
    "Outfit (locked): dress the child in exactly the outfit of image 1, $1, with the same cut, color and fabric, the same in every view,",
  ) +
  (prompt.includes("the child wears exactly")
    ? " Use image 1 for clothing only, never its background or layout."
    : "");

/** Says which of the attached pictures shows the face. Short, because a prompt has its limit. */
export const withFacePhoto = (prompt: string, image: number, subject: Subject = "adult"): string =>
  oneLine([
    prompt,
    `Image ${image} is a photo of this ${subject === "animal" ? "animal" : "person"}: show that same face in this art style, not prettier, plus what the description adds. Copy nothing else.`,
  ]);

export const withReferencePicture = (prompt: string, image: number): string =>
  oneLine([
    prompt,
    `Image ${image} is a reference for the outfit: take from it the clothes, accessories and condition that the Outfit text leaves open, in this art style; where they differ, the text wins. Never copy its face, hair, body, pose or background.`,
  ]);
