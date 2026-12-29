import { toast } from "sonner";
import { copyPicture, downloadPicture, pictureFileName } from "./picture-export";

/** Saves or copies a picture that is on the screen, and says how it went. */
export const usePictureExport = (
  image: () => HTMLImageElement | null | undefined,
  title: string,
  extension: string,
) => {
  const copy = async (): Promise<void> => {
    const shown = image();
    if (!shown) {
      return;
    }
    try {
      await copyPicture(shown);
      toast.success("Picture copied");
    } catch {
      toast.error("The picture could not be copied");
    }
  };

  const download = (): void => {
    const shown = image();
    if (shown) {
      downloadPicture(shown.src, pictureFileName(title, extension));
    }
  };

  return { copy, download };
};
