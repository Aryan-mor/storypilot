import { MapPin } from "lucide-react";
import type { Ref } from "react";
import { CardPicture } from "@/components/card-picture";
import { GalleryCard } from "@/components/gallery";
import { PictureStateBadge } from "@/components/picture-state-badge";
import { PLACES } from "@/sections";
import type { Place } from "./place-actions";

interface PlaceTileProps {
  place: Place;
  ref?: Ref<HTMLLIElement>;
  worldName: string;
}

/** A picture and a name. Everything else is on the page of the place. */
export const PlaceTile = ({ place, ref, worldName }: PlaceTileProps) => {
  const { approvedAt, id, isOutdated, name, picture } = place;
  return (
    <GalleryCard
      badge={
        <PictureStateBadge
          isApproved={Boolean(approvedAt)}
          isOutdated={isOutdated}
          picture={picture}
        />
      }
      detail={worldName}
      picture={<CardPicture alt={name} icon={MapPin} picture={picture} />}
      shape="tall"
      title={name}
      to={`/${PLACES.slug}/${id}`}
      {...(ref ? { ref } : {})}
    />
  );
};
