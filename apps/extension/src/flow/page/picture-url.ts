/**
 * The path ends in options such as `=s512-rw`, and a query such as `?authuser=…` can follow it. The
 * same picture has the same address apart from the options.
 */
const OPTIONS = /(?:=[a-z][^/=?]*)?(?=\?|$)/i;

export const pictureId = (url: string): string => url.replace(OPTIONS, "");

export const fullSizeUrl = (url: string): string => url.replace(OPTIONS, "=s0");
