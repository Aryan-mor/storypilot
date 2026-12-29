import { PictureImage } from "@/components/picture-image";
import { SavedPicture } from "@/components/saved-picture";
import type { WorldId } from "@packages/db/worlds/worlds";
import { builtInOutfit } from "./outfit-pictures";
import type { KindView } from "./use-worlds";

interface OutfitImageProps {
  alt: string;
  className: string;
  kind: KindView;
  worldId: WorldId;
}

/** The outfit picture of a kind, or nothing while it has none. */
export const OutfitImage = ({
  alt,
  className,
  kind: { id, picture },
  worldId,
}: OutfitImageProps) => {
  if (picture) {
    return <SavedPicture alt={alt} className={className} key={picture} name={picture} />;
  }
  const builtIn = builtInOutfit(worldId, id);
  return builtIn ? (
    <PictureImage alt={alt} className={className} mediaType="image/jpeg" src={builtIn} />
  ) : null;
};
