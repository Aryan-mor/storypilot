import type { ClothesFiles } from "@packages/core/characters/sheets";
import animeChild from "../../../resources/clothes-anime-child.jpg?asset";
import animeDemon from "../../../resources/clothes-anime-demon.jpg?asset";
import animeMan from "../../../resources/clothes-anime-man.jpg?asset";
import animeWoman from "../../../resources/clothes-anime-woman.jpg?asset";
import man from "../../../resources/clothes-man.jpg?asset";
import realChild from "../../../resources/clothes-real-child.jpg?asset";
import webtoonChild from "../../../resources/clothes-webtoon-child.jpg?asset";
import webtoonMan from "../../../resources/clothes-webtoon-man.jpg?asset";
import webtoonWoman from "../../../resources/clothes-webtoon-woman.jpg?asset";
import woman from "../../../resources/clothes-woman.jpg?asset";

export const CLOTHES_FILES: ClothesFiles = {
  anime: { boy: animeChild, demon: animeDemon, girl: animeChild, man: animeMan, woman: animeWoman },
  real: { boy: realChild, girl: realChild, man, woman },
  webtoon: { boy: webtoonChild, girl: webtoonChild, man: webtoonMan, woman: webtoonWoman },
};
