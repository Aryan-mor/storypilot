/** What every world says about the views of a sheet. */
export const SHEET_VIEWS = [
  "Left ~60%: four full-body standing views from head to toe at identical scale with feet aligned on one baseline: front view, three-quarter view, side profile view, and back view.",
  "Right ~40%: the top two-thirds is one large, razor-sharp front head-and-shoulders portrait with a neutral expression; the bottom third holds two medium head shots: a three-quarter view and a gentle smile.",
  "Keep the face, hairstyle, hair color, eye color, skin tone, body build, height, tattoos and marks identical in every view.",
] as const;

export const PEOPLE = {
  woman: {
    name: "Woman",
    clothes: "a charcoal sports bra and short athletic shorts, nothing over them",
    firstDescription:
      "26 years old, slim build, average height, light olive skin, shoulder-length wavy dark brown hair, brown eyes, oval face, defined brows, no tattoos or scars.",
  },
  man: {
    name: "Man",
    clothes: "only short charcoal athletic shorts, with a bare torso",
    firstDescription:
      "28 years old, athletic build, tall, light olive skin, short dark brown hair, brown eyes, square jaw, light stubble, no tattoos or scars.",
  },
} as const;
