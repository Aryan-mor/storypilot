/** Characters that Windows does not allow in a file name. */
const FORBIDDEN_IN_FILE_NAME = /[\\/:*?"<>|]/g;

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export const extensionOf = (mediaType: string): string => EXTENSIONS[mediaType] ?? "jpg";

/** A file name made of what the picture shows. */
export const pictureFileName = (title: string, extension: string): string => {
  const name = title.replaceAll(FORBIDDEN_IN_FILE_NAME, " ").trim() || "picture";
  return `${name}.${extension}`;
};

const toPng = (image: HTMLImageElement): Promise<Blob> => {
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  canvas.getContext("2d")?.drawImage(image, 0, 0);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error("The picture could not be read"));
      }
    }, "image/png");
  });
};

/** The clipboard takes only PNG, so the picture is drawn again. */
export const copyPicture = async (image: HTMLImageElement): Promise<void> => {
  await navigator.clipboard.write([new ClipboardItem({ "image/png": toPng(image) })]);
};

/** The system asks where to save it. */
export const downloadPicture = (url: string, fileName: string): void => {
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
};
