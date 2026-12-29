import type { Ref } from "react";
import { GalleryCard } from "@/components/gallery";
import { PictureStateBadge } from "@/components/picture-state-badge";
import { CHARACTERS } from "@/sections";
import type { Character } from "./character-actions";
import { CharacterFace } from "./character-face";

const StateBadge = ({ approvedAt, looks, picture }: Character) => {
  const isLookWaiting = looks.some((look) => look.picture && !look.approvedAt);
  return (
    <PictureStateBadge
      isApproved={Boolean(approvedAt) && !isLookWaiting}
      // An identity sheet that still waits comes first, because the looks are drawn from it.
      isOutdated={Boolean(approvedAt) && looks.some((look) => look.isOutdated)}
      picture={picture}
    />
  );
};

interface CharacterTileProps {
  character: Character;
  ref?: Ref<HTMLLIElement>;
}

/** A face and a name. Everything else is on the page of the character. */
export const CharacterTile = ({ character, ref }: CharacterTileProps) => {
  const { id, name, picture } = character;
  return (
    <GalleryCard
      badge={<StateBadge {...character} />}
      picture={<CharacterFace name={name} picture={picture} />}
      shape="face"
      title={name}
      to={`/${CHARACTERS.slug}/${id}`}
      {...(ref ? { ref } : {})}
    />
  );
};
