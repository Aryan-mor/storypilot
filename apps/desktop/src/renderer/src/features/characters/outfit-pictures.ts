import type { Kind, WorldId } from "@packages/db/worlds/worlds";
import animeDemon from "../../../../../resources/clothes-anime-demon.jpg";
import animeMan from "../../../../../resources/clothes-anime-man.jpg";
import animeWoman from "../../../../../resources/clothes-anime-woman.jpg";
import man from "../../../../../resources/clothes-man.jpg";
import webtoonMan from "../../../../../resources/clothes-webtoon-man.jpg";
import webtoonWoman from "../../../../../resources/clothes-webtoon-woman.jpg";
import woman from "../../../../../resources/clothes-woman.jpg";

/** The same pictures that the main process sends along when a sheet is drawn. */
export const OUTFIT_PICTURES: Record<WorldId, Partial<Record<Kind, string>>> = {
  anime: { demon: animeDemon, man: animeMan, woman: animeWoman },
  real: { man, woman },
  webtoon: { man: webtoonMan, woman: webtoonWoman },
};
