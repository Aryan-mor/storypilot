import { isBuiltInKind, isBuiltInWorld } from "@packages/db/worlds/worlds";
import type { BuiltInKind, BuiltInWorld, Kind, WorldId } from "@packages/db/worlds/worlds";
import animeDemon from "../../../../../resources/clothes-anime-demon.jpg";
import animeMan from "../../../../../resources/clothes-anime-man.jpg";
import animeWoman from "../../../../../resources/clothes-anime-woman.jpg";
import man from "../../../../../resources/clothes-man.jpg";
import webtoonMan from "../../../../../resources/clothes-webtoon-man.jpg";
import webtoonWoman from "../../../../../resources/clothes-webtoon-woman.jpg";
import woman from "../../../../../resources/clothes-woman.jpg";

/** The same pictures that the main process sends along when a sheet is drawn. */
const PICTURES: Record<BuiltInWorld, Partial<Record<BuiltInKind, string>>> = {
  anime: { demon: animeDemon, man: animeMan, woman: animeWoman },
  real: { man, woman },
  webtoon: { man: webtoonMan, woman: webtoonWoman },
};

/** The outfit picture that the app brings for a kind of one of its worlds. */
export const builtInOutfit = (world: WorldId, kind: Kind): string | undefined =>
  isBuiltInWorld(world) && isBuiltInKind(kind) ? PICTURES[world][kind] : undefined;
