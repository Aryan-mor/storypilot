import type { OwnKind, OwnWorld } from "@packages/db/worlds/table";
import { oneLine } from "../pictures/one-line";
import { drawnWorld } from "./drawn-world";
import { REAL } from "./real";
import type { KindWords, World } from "./world";

/** Added for every kind and world of the user, because characters are adults in every world. */
const ADULT_BODY = "An adult, with an adult face and natural adult body proportions.";
const ADULTS = "Every person is an adult.";

// Not "no 3D render", which a style of the user may well ask for.
const DRAWING = {
  avoid: "Not a photograph: no skin pores and no film grain.",
  lead: "",
  pictureWord: "illustrated",
};
const PHOTO = {
  avoid: "Not a drawing, cartoon or 3D render.",
  lead: "Photorealistic film still with natural human proportions and skin texture.",
  pictureWord: "photorealistic",
};

/** For words that stand on their own. */
const sentence = (text: string): string => (text === "" || /[.!?]$/.test(text) ? text : `${text}.`);

/** For words that a prompt puts in the middle of a sentence. */
export const phrase = (text: string): string => text.replace(/[.!?\s]+$/, "");

const ownKindWords = ({ body, clothes, firstDescription, name }: OwnKind): KindWords => ({
  body: oneLine([sentence(body), ADULT_BODY]).trim(),
  clothes: phrase(clothes),
  firstDescription,
  inScript: phrase(name),
  name,
});

/** The words of a world of the user, put together like those of a drawn world of the app. */
export const ownWorld = (
  { background, face, medium, name, style }: OwnWorld,
  kinds: readonly OwnKind[],
): World => {
  const { avoid, lead, pictureWord } = medium === "photo" ? PHOTO : DRAWING;
  const words = {
    avoid,
    background: sentence(background),
    kinds: Object.fromEntries(kinds.map((kind) => [kind.id, ownKindWords(kind)])),
    name,
    pictureWord,
    style: oneLine([lead, sentence(style), ADULTS]).trim(),
  };
  const withFace = drawnWorld({ ...words, face: sentence(face) });
  // Only the identity sheet shapes a face. What follows copies it, and a prompt has its limit.
  const withoutFace = drawnWorld({ ...words, face: "" });
  // A place is empty, so nothing about people belongs in its words.
  const emptyLead = medium === "photo" ? "Photorealistic film still." : "";
  const placeStyle = oneLine([emptyLead, sentence(style)]).trim();
  const { place } = drawnWorld({ ...words, face: "", style: placeStyle });
  const sheet = { ...withFace.sheet, outfitTitle: withoutFace.sheet.outfitTitle };
  return medium === "photo"
    ? {
        ...withFace,
        place,
        sheet: { ...sheet, sameCharacter: REAL.sheet.sameCharacter },
        shot: { ...withoutFace.shot, sameCharacters: REAL.shot.sameCharacters },
      }
    : { ...withFace, place, sheet, shot: withoutFace.shot };
};
