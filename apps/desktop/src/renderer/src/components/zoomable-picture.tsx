import { SavedPicture } from "@/components/saved-picture";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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

/** A small view that opens a large one, because faces are hard to judge in the small one. */
export const ZoomablePicture = ({ description, name, title }: ZoomablePictureProps) => (
  <Dialog>
    <DialogTrigger
      aria-label={`Look closely at the ${title}`}
      className="size-full cursor-zoom-in rounded-lg focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none focus-visible:ring-inset"
    >
      <SavedPicture alt={title} className="size-full object-contain" name={name} />
    </DialogTrigger>
    <DialogContent className="sm:max-w-[min(90vw,80rem)]">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <SavedPicture alt={title} className="max-h-[75vh] w-full object-contain" name={name} />
    </DialogContent>
  </Dialog>
);
