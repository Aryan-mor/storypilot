import { useEffect, useState } from "react";
import { FilePicture } from "@/components/file-picture";
import type { OpenPictureResult } from "../../../../shared/pictures";

interface SavedPictureProps {
  alt: string;
  className?: string;
  /** The file name in the pictures folder. Give it as `key` too, so another picture starts empty. */
  name: string;
}

export const SavedPicture = ({ alt, className, name }: SavedPictureProps) => {
  const [result, setResult] = useState<OpenPictureResult>();

  useEffect(() => {
    void window.storypilot.pictures.open(name).then(setResult);
  }, [name]);

  if (!result) {
    return null;
  }
  return result.ok ? (
    <FilePicture alt={alt} {...(className ? { className } : {})} file={result.file} />
  ) : (
    <p className="p-4 text-sm text-destructive" role="alert">
      {result.problem}
    </p>
  );
};
