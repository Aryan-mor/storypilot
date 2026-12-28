import { createHash, timingSafeEqual } from "node:crypto";
import { hex32Schema } from "@packages/protocol/messages";

export const tokenSchema = hex32Schema;

/** Must keep the token encrypted. */
export interface TokenStore {
  read: () => Promise<string | undefined>;
  remove: () => Promise<void>;
  write: (token: string) => Promise<void>;
}

const digest = (text: string): Buffer => createHash("sha256").update(text).digest();

export const bearer = (token: string): string => `Bearer ${token}`;

/** Takes the same time for every wrong token, so the time says nothing about the right one. */
export const isAuthorized = (header: string | undefined, token: string | undefined): boolean =>
  header !== undefined &&
  token !== undefined &&
  timingSafeEqual(digest(header), digest(bearer(token)));
