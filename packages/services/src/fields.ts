import { z } from "zod";
import { readServiceAccount } from "./service-account";

const LOCAL_HOSTS: readonly string[] = ["localhost", "127.0.0.1", "[::1]"];

const isPrivateAddress = (address: string): boolean => {
  const { hostname, protocol } = new URL(address);
  return protocol === "https:" || LOCAL_HOSTS.includes(hostname);
};

export const requiredText = (message: string) => z.string().trim().min(1, message);

export const apiKeySchema = requiredText("Enter an API key");

export const vertexKeySchema = z
  .string()
  .refine((json) => readServiceAccount(json) !== undefined, "Paste the whole JSON key file");

/** The address of a service of the user's own. A key goes over plain http only to this computer. */
export const baseUrlSchema = z
  .url({ abort: true, error: "Enter a full address", protocol: /^https?$/ })
  .refine(isPrivateAddress, "Use https, except on this computer");
