/** What every world says about the views of a sheet. */
export const SHEET_VIEWS = [
  "Left ~60%: four full-body standing views from head to toe at identical scale with feet aligned on one baseline: front view, three-quarter view, side profile view, and back view.",
  "Right ~40%: the top two-thirds is one large, razor-sharp front head-and-shoulders portrait with a neutral expression; the bottom third holds two medium head shots: a three-quarter view and a gentle smile.",
  "Keep the face, hairstyle, hair color, eye color, skin tone, body build, height, tattoos and marks identical in every view.",
] as const;

/** Said wherever a child is drawn, and added to every body of a child. */
export const CHILD_BODY = "A child with a child's face and natural child proportions.";

const CHILD_WORDS = { body: CHILD_BODY, subject: "child" } as const;

export const PEOPLE = {
  woman: {
    name: "Woman",
    subject: "adult",
    clothes: "a charcoal sports bra and short athletic shorts, nothing over them",
    firstDescription:
      "26 years old, slim build, average height, light olive skin, shoulder-length wavy dark brown hair, brown eyes, oval face, defined brows, no tattoos or scars.",
  },
  man: {
    name: "Man",
    subject: "adult",
    clothes: "only short charcoal athletic shorts, with a bare torso",
    firstDescription:
      "28 years old, athletic build, tall, light olive skin, short dark brown hair, brown eyes, square jaw, light stubble, no tattoos or scars.",
  },
} as const;

/** Their outfits are words only: the app has no outfit pictures of them. */
export const CHILDREN = {
  girl: {
    ...CHILD_WORDS,
    name: "Girl",
    clothes:
      "a loose plain light-grey crew-neck T-shirt with short sleeves, loose plain charcoal full-length cotton trousers and plain white sneakers, no logos or patterns",
    firstDescription:
      "8 years old, average height for that age, light olive skin, dark brown hair in two braids, brown eyes, round cheerful face, no marks.",
    inScript: "a girl, a child",
  },
  boy: {
    ...CHILD_WORDS,
    name: "Boy",
    clothes:
      "a loose plain light-grey crew-neck T-shirt with short sleeves, loose plain charcoal full-length cotton trousers and plain white sneakers, no logos or patterns",
    firstDescription:
      "8 years old, average height for that age, light olive skin, short tousled dark brown hair, brown eyes, round cheerful face, no marks.",
    inScript: "a boy, a child",
  },
} as const;
