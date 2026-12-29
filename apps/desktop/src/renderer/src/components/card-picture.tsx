import type { LucideIcon } from "lucide-react";
import { SavedPicture } from "@/components/saved-picture";

interface CardPictureProps {
  alt: string;
  /** Shown while there is no picture. */
  icon: LucideIcon;
  picture: string | null;
}

/** The picture that fills a gallery card. */
export const CardPicture = ({ alt, icon, picture }: CardPictureProps) => {
  const Icon = icon;
  return picture ? (
    <SavedPicture
      alt={alt}
      className="size-full animate-in object-cover fade-in-0"
      key={picture}
      name={picture}
    />
  ) : (
    <Icon aria-hidden className="size-1/4 opacity-50" />
  );
};
