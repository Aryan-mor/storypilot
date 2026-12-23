import { useEffect, useState } from "react";
import type { PictureFile } from "@packages/protocol/files";

interface PictureResultProps {
  file: PictureFile;
  path: string;
}

export const PictureResult = ({ file, path }: PictureResultProps) => {
  const [url, setUrl] = useState("");

  useEffect(() => {
    const next = URL.createObjectURL(new Blob([file.bytes], { type: file.mediaType }));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address must be made and released together
    setUrl(next);
    return () => {
      URL.revokeObjectURL(next);
    };
  }, [file]);

  return (
    <figure className="space-y-3 border-t pt-5">
      {url ? <img alt="Result from Flow" className="max-h-96 rounded-lg" src={url} /> : null}
      <figcaption className="text-sm break-all text-muted-foreground">Saved as {path}</figcaption>
    </figure>
  );
};
