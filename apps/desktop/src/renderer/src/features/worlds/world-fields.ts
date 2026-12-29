import type { TextField } from "@/components/text-form";
import { MAX_DESCRIPTION_LENGTH } from "@packages/core/characters/character-limits";
import {
  MAX_BACKGROUND_LENGTH,
  MAX_BODY_LENGTH,
  MAX_CLOTHES_LENGTH,
  MAX_FACE_LENGTH,
  MAX_KIND_NAME_LENGTH,
  MAX_STYLE_LENGTH,
  MAX_WORLD_NAME_LENGTH,
} from "@packages/core/worlds/world-limits";
import type { Medium } from "@packages/db/worlds/worlds";

export type WorldText = Record<"background" | "face" | "name" | "style", string>;
export type KindText = Record<"body" | "clothes" | "firstDescription" | "name", string>;

export const MEDIUM_TITLES: Record<Medium, string> = { drawing: "Drawings", photo: "Photos" };

const STYLE_HINTS: Record<Medium, string> = {
  drawing:
    "What kind of drawing, as a prompt says it. For example: watercolour storybook illustration, soft ink lines, warm colours.",
  photo:
    "What kind of photo, as a prompt says it. For example: 1970s film colours, warm desert light.",
};

export const worldFields = (medium: Medium): readonly TextField<keyof WorldText>[] => [
  { label: "Name", maxLength: MAX_WORLD_NAME_LENGTH, name: "name" },
  {
    hint: STYLE_HINTS[medium],
    isLong: true,
    label: "Art style",
    maxLength: MAX_STYLE_LENGTH,
    name: "style",
  },
  {
    hint: "For example: large eyes, small nose.",
    isLong: true,
    isOptional: true,
    label: "Faces",
    maxLength: MAX_FACE_LENGTH,
    name: "face",
  },
  {
    hint: "For example: softly painted, little detail.",
    isOptional: true,
    label: "Backgrounds",
    maxLength: MAX_BACKGROUND_LENGTH,
    name: "background",
  },
];

export const KIND_FIELDS: readonly TextField<keyof KindText>[] = [
  { label: "Name", maxLength: MAX_KIND_NAME_LENGTH, name: "name" },
  {
    hint: "What a new character of this kind starts with: age, build, skin, hair, eyes and face. Adults only.",
    isLong: true,
    label: "First description",
    maxLength: MAX_DESCRIPTION_LENGTH,
    name: "firstDescription",
  },
  {
    hint: "In words, such as: a plain green tunic and bare feet. Its picture comes next.",
    isLong: true,
    label: "Basic outfit",
    maxLength: MAX_CLOTHES_LENGTH,
    name: "clothes",
  },
  {
    hint: "What every body of this kind has, such as pointed ears or wings.",
    isLong: true,
    isOptional: true,
    label: "Body",
    maxLength: MAX_BODY_LENGTH,
    name: "body",
  },
];
