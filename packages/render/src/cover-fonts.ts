/** The font family a cover draws one language's texts with, and the file ffmpeg copies for it. */
export interface CoverFont {
  file: string;
  name: string;
}

const VAZIRMATN: CoverFont = { file: "Vazirmatn-ExtraBold.ttf", name: "Vazirmatn ExtraBold" };

/**
 * One entry per language, so a language added later can get its own font without touching the
 * others. Vazirmatn ExtraBold also covers Latin, so it is the default for every language today.
 */
const COVER_FONTS: Record<string, CoverFont> = {
  en: VAZIRMATN,
  fa: VAZIRMATN,
};

export const coverFont = (language: string): CoverFont => COVER_FONTS[language] ?? VAZIRMATN;
