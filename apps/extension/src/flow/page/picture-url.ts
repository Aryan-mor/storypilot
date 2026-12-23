/** The address ends in options such as `=s512-rw`. The same picture has the same address before them. */
const OPTIONS = /=[a-z][^/=]*$/i;

export const pictureId = (url: string): string => url.replace(OPTIONS, "");

export const fullSizeUrl = (url: string): string => `${pictureId(url)}=s0`;
