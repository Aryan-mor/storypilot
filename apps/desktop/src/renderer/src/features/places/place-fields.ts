import type { TextField } from "@/components/text-form";
import {
  MAX_PLACE_DESCRIPTION_LENGTH,
  MAX_PLACE_NAME_LENGTH,
} from "@packages/core/places/place-limits";

const fieldsWith = (hint: string): readonly TextField<"description" | "name">[] => [
  { label: "Name", maxLength: MAX_PLACE_NAME_LENGTH, name: "name" },
  {
    hint,
    isLong: true,
    label: "Description",
    maxLength: MAX_PLACE_DESCRIPTION_LENGTH,
    name: "description",
  },
];

export const PLACE_FIELDS = fieldsWith(
  "In English, without people: the fixed landmarks, what stands there, and where. Leave out the time of day and the weather.",
);

export const CHANGED_PLACE_FIELDS = fieldsWith(
  "In English: what is there now, with its colour, where it stands, and the damage.",
);
