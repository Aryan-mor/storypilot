import { useEffect, useState } from "react";
import type { PictureFile } from "@packages/protocol/files";

interface FilePictureProps {
  alt: string;
  className?: string;
  file: PictureFile;
}

/** Shows a picture that came from the main process as bytes. */
export const FilePicture = ({ alt, className, file }: FilePictureProps) => {
  const [url, setUrl] = useState("");

  useEffect(() => {
    const next = URL.createObjectURL(new Blob([file.bytes], { type: file.mediaType }));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address must be made and released together
    setUrl(next);
    return () => {
      URL.revokeObjectURL(next);
    };
  }, [file]);

  return url ? <img alt={alt} className={className} src={url} /> : null;
};
