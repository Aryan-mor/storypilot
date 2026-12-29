import { UserRound } from "lucide-react";
import { useState, type SyntheticEvent } from "react";
import { SavedPicture } from "@/components/saved-picture";
import { cn } from "@packages/ui/lib/utils";

/** A sheet is 16:9. A picture of the user's own with another shape is not cut to its face. */
const SHEET_RATIO = 16 / 9;
const RATIO_SLACK = 0.1;

const isSheetShaped = ({ naturalHeight, naturalWidth }: HTMLImageElement): boolean =>
  Math.abs(naturalWidth / naturalHeight - SHEET_RATIO) < RATIO_SLACK;

interface CharacterFaceProps {
  name: string;
  /** The identity sheet, which has a large portrait at its top right. */
  picture: string | null;
}

/** The face of a character, cut out of the identity sheet. */
export const CharacterFace = ({ name, picture }: CharacterFaceProps) => {
  const [isSheet, setIsSheet] = useState(false);

  if (!picture) {
    return <UserRound aria-hidden className="size-1/3 opacity-50" />;
  }
  const measure = ({ target }: SyntheticEvent): void => {
    if (target instanceof HTMLImageElement) {
      setIsSheet(isSheetShaped(target));
    }
  };
  return (
    <div className="size-full" onLoad={measure}>
      <SavedPicture
        alt={name}
        className={cn(
          "size-full animate-in object-cover fade-in-0",
          isSheet && "[object-view-box:inset(0_2%_36%_68%)]",
        )}
        key={picture}
        name={picture}
      />
    </div>
  );
};
