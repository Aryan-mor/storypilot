import type { ClothesFiles } from "@packages/core/characters/sheets";
import animeDemon from "../../../resources/clothes-anime-demon.jpg?asset";
import animeMan from "../../../resources/clothes-anime-man.jpg?asset";
import animeWoman from "../../../resources/clothes-anime-woman.jpg?asset";
import man from "../../../resources/clothes-man.jpg?asset";
import webtoonMan from "../../../resources/clothes-webtoon-man.jpg?asset";
import webtoonWoman from "../../../resources/clothes-webtoon-woman.jpg?asset";
import woman from "../../../resources/clothes-woman.jpg?asset";

export const CLOTHES_FILES: ClothesFiles = {
  anime: { demon: animeDemon, man: animeMan, woman: animeWoman },
  real: { man, woman },
  webtoon: { man: webtoonMan, woman: webtoonWoman },
};
