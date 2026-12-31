import { defineBuiltIn } from "./define-built-in";

export const VEHICLES_SKILL = defineBuiltIn({
  body: `- Name the exact model and the colour of each vehicle once, and use the same words every time. The vehicle never changes model or colour.
- A scene with two or more vehicles happens on a wide street, so each vehicle has room and a clear place.
- Say where each vehicle stands and which way it faces, in the description of the place and in each picture.`,
  category: "sequence",
  description: "Use when a car, a bike or another vehicle is in a scene.",
  name: "Vehicles stay the same",
  slug: "vehicles-consistent",
});
