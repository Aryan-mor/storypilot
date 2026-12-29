import { DRAWN_PEOPLE, drawnWorld } from "./drawn-world";

export const ANIME_LOOK = {
  background: "Detailed painted background.",
  face: "Large expressive eyes, simplified nose and mouth.",
  style:
    "Modern TV anime art: crisp clean line art, flat cel shading with clear shadow shapes, clear saturated colours.",
} as const;

export const ANIME = drawnWorld({
  ...ANIME_LOOK,
  kinds: {
    ...DRAWN_PEOPLE,
    demon: {
      name: "Demon",
      subject: "adult",
      clothes:
        "a plain dark charcoal sleeveless tunic with a simple belt and loose dark trousers, with bare feet",
      firstDescription:
        "Adult male demon, very tall, broad and muscular, deep red skin, two black horns curving back, glowing amber eyes, long black hair, pointed ears, small fangs, black claws, no tail and no wings.",
      body: "An adult humanoid demon standing on two legs: horns, pointed ears, small fangs, clawed hands and an unnatural skin colour, exactly as described. The whole horns stay inside the frame in every view.",
      bareBody: "Bare clawed feet.",
      inScript: "a demon, not a human",
    },
  },
  name: "Anime",
  pictureWord: "anime-style",
});
