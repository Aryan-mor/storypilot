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

export const CHARACTER_FIELDS: readonly TextField<"description" | "name">[] = [
  { label: "Name", maxLength: MAX_CHARACTER_NAME_LENGTH, name: "name" },
  {
    hint: "Age, build, skin, hair, eyes, face and marks, without clothes. Adults only.",
    isLong: true,
    label: "Description",
    maxLength: MAX_DESCRIPTION_LENGTH,
    name: "description",
  },
];

export const NEW_CHARACTER_FIELDS = [...CHARACTER_FIELDS, OUTFIT];

export const LOOK_FIELDS: readonly TextField<"name" | "outfit">[] = [
  {
    hint: "For example: winter coat, or after the accident.",
    label: "Name of the look",
    maxLength: MAX_LOOK_NAME_LENGTH,
    name: "name",
  },
  OUTFIT,
];
