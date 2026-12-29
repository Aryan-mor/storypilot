import type { TextField } from "@/components/text-form";
import {
  MAX_CHARACTER_NAME_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  MAX_LOOK_NAME_LENGTH,
  MAX_OUTFIT_LENGTH,
} from "@packages/core/characters/character-limits";

const OUTFIT: TextField<"outfit"> = {
  hint: "Clothes, shoes, accessories and condition, such as an arm in a cast. The face stays the same.",
  isLong: true,
  label: "Outfit",
  maxLength: MAX_OUTFIT_LENGTH,
  name: "outfit",
};

const DESCRIPTION_HINT =
  "Age, build, skin, hair, eyes, face and marks. Adults only, except for a kind for a child. The sheet shows the basic outfit of the kind; add other clothes as a look.";

const characterFields = (hint: string): readonly TextField<"description" | "name">[] => [
  { label: "Name", maxLength: MAX_CHARACTER_NAME_LENGTH, name: "name" },
  {
    hint,
    isLong: true,
    label: "Description",
    maxLength: MAX_DESCRIPTION_LENGTH,
    name: "description",
  },
];

export const CHARACTER_FIELDS = characterFields(DESCRIPTION_HINT);

export const NEW_CHARACTER_FIELDS = characterFields(
  `A kind fills this in. Change it, or characters of one kind look alike. ${DESCRIPTION_HINT}`,
);

export const LOOK_FIELDS: readonly TextField<"name" | "outfit">[] = [
  {
    hint: "For example: winter coat, or after the accident.",
    label: "Name of the look",
    maxLength: MAX_LOOK_NAME_LENGTH,
    name: "name",
  },
  OUTFIT,
];
