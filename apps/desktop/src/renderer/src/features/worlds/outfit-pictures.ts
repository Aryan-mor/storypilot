import { isBuiltInKind, isBuiltInWorld } from "@packages/db/worlds/worlds";
import type { BuiltInKind, BuiltInWorld, Kind, WorldId } from "@packages/db/worlds/worlds";
import animeChild from "../../../../../resources/clothes-anime-child.jpg";
import animeDemon from "../../../../../resources/clothes-anime-demon.jpg";
import animeMan from "../../../../../resources/clothes-anime-man.jpg";
import animeWoman from "../../../../../resources/clothes-anime-woman.jpg";
import man from "../../../../../resources/clothes-man.jpg";
import realChild from "../../../../../resources/clothes-real-child.jpg";
import webtoonChild from "../../../../../resources/clothes-webtoon-child.jpg";
import webtoonMan from "../../../../../resources/clothes-webtoon-man.jpg";
import webtoonWoman from "../../../../../resources/clothes-webtoon-woman.jpg";
import woman from "../../../../../resources/clothes-woman.jpg";

/** The same pictures that the main process sends along when a sheet is drawn. */
const PICTURES: Record<BuiltInWorld, Partial<Record<BuiltInKind, string>>> = {
  anime: { boy: animeChild, demon: animeDemon, girl: animeChild, man: animeMan, woman: animeWoman },
  real: { boy: realChild, girl: realChild, man, woman },
  webtoon: { boy: webtoonChild, girl: webtoonChild, man: webtoonMan, woman: webtoonWoman },
};

/** The outfit picture that the app brings for a kind of one of its worlds. */
export const builtInOutfit = (world: WorldId, kind: Kind): string | undefined =>
  isBuiltInWorld(world) && isBuiltInKind(kind) ? PICTURES[world][kind] : undefined;
