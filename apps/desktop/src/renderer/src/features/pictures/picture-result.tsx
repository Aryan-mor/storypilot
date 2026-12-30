import { FilePicture } from "@/components/file-picture";
import type { PictureFile } from "@packages/pictures/picture-file";

interface PictureResultProps {
  file: PictureFile;
  path: string;
}

export const PictureResult = ({ file, path }: PictureResultProps) => (
  <figure className="space-y-3 border-t pt-5">
    <FilePicture alt="The new picture" className="max-h-96 rounded-lg" file={file} />
    <figcaption className="text-sm break-all text-muted-foreground">Saved as {path}</figcaption>
  </figure>
);
