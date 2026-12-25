/** Google puts `/u/1` in front of the path when another of the signed-in accounts is used. */
export const toSitePath = (pathname: string): string =>
  pathname.replace(/^\/u\/\d+(?=\/|$)/, "") || "/";
