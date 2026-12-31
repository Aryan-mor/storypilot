import { defineBuiltIn } from "./define-built-in";

export const WARDROBE_SKILL = defineBuiltIn({
  body: `- A character never wears exactly the same outfit on a new story day. Give each day its own outfit.
- The first reference picture of a character uses simple, neutral clothes, so later looks can change from it.
- Clothes and state in one sequence must agree: not barefoot and in shoes, not sunglasses on the face and on a chain, not two earrings in one line and one in another.
- Modern, trendy and attractive styling.
- Women do not wear a hijab or a headscarf unless the story says so.
- The import warns about a character whose clothes or state contradict each other in one sequence.`,
  category: "wardrobe",
  checks: ["wardrobe-conflict"],
  description: "Use when you choose the clothes, hair, accessories or condition of a character.",
  name: "Wardrobe by story day",
  slug: "wardrobe-by-story-day",
});
