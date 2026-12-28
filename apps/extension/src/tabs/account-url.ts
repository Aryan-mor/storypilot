import { toSitePath } from "../page/site-path";

/** Another path for the same Google account that the address uses now. */
export const keepAccount = (current: string, path: string): string => {
  const { origin, pathname, searchParams } = new URL(current);
  const prefix = pathname.slice(0, pathname.length - toSitePath(pathname).length);
  const user = searchParams.get("authuser");
  const url = new URL(`${prefix.replace(/\/$/, "")}${path}`, origin);
  if (user !== null) {
    url.searchParams.set("authuser", user);
  }
  return url.href;
};

/** The address that asks Google for one of the accounts that are signed in to Chrome. */
export const asAccount = (origin: string, path: string, account: string): string => {
  const url = new URL(path, origin);
  url.searchParams.set("authuser", account);
  return url.href;
};
