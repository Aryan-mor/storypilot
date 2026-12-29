import { Copy, Download } from "lucide-react";
import { useRef } from "react";
import { SavedPicture } from "@/components/saved-picture";
import { usePictureExport } from "@/lib/use-picture-export";
import { Button } from "@packages/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@packages/ui/components/dialog";

interface ZoomablePictureProps {
  /** What to judge in the large view. */
  description: string;
  /** The file name in the pictures folder. */
  name: string;
  title: string;
}

const LargePicture = ({ description, name, title }: ZoomablePictureProps) => {
  const frame = useRef<HTMLDivElement>(null);
  const { copy, download } = usePictureExport(
    () => frame.current?.querySelector("img"),
    title,
    name.slice(name.lastIndexOf(".") + 1),
  );

  return (
    <DialogContent className="sm:max-w-[min(90vw,80rem)]">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <div ref={frame}>
        <SavedPicture alt={title} className="max-h-[70vh] w-full object-contain" name={name} />
      </div>
      <DialogFooter>
        <Button
          onClick={() => {
            void copy();
          }}
          size="sm"
          variant="outline"
        >
          <Copy />
          Copy image
        </Button>
        <Button onClick={download} size="sm" variant="outline">
          <Download />
          Download image
        </Button>
      </DialogFooter>
    </DialogContent>
  );
};

/** A small view that opens a large one, because faces are hard to judge in the small one. */
export const ZoomablePicture = (props: ZoomablePictureProps) => (
  <Dialog>
    <DialogTrigger
      aria-label={`Look closely at the ${props.title}`}
      className="size-full cursor-zoom-in rounded-lg focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none focus-visible:ring-inset"
    >
      <SavedPicture alt={props.title} className="size-full object-contain" name={props.name} />
    </DialogTrigger>
    <LargePicture {...props} />
  </Dialog>
);
