import { Copy, Download } from "lucide-react";
import { useRef, type MouseEvent } from "react";
import { extensionOf } from "@/lib/picture-export";
import { usePictureExport } from "@/lib/use-picture-export";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@packages/ui/components/context-menu";

interface PictureImageProps {
  alt: string;
  className?: string | undefined;
  mediaType: string;
  src: string;
}

// The menu is drawn elsewhere, but its clicks still reach a link or button around the picture.
const stopClick = (event: MouseEvent): void => {
  event.stopPropagation();
};

/** A picture that the right mouse button copies or downloads. */
export const PictureImage = ({ alt, className, mediaType, src }: PictureImageProps) => {
  const image = useRef<HTMLImageElement>(null);
  const { copy, download } = usePictureExport(() => image.current, alt, extensionOf(mediaType));

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <img alt={alt} className={className} ref={image} src={src} />
      </ContextMenuTrigger>
      <ContextMenuContent onClick={stopClick}>
        <ContextMenuItem
          onSelect={() => {
            void copy();
          }}
        >
          <Copy />
          Copy image
        </ContextMenuItem>
        <ContextMenuItem onSelect={download}>
          <Download />
          Download image
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
};
