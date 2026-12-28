const HMAC = { hash: "SHA-256", name: "HMAC" } as const;
const SECRET_BYTES = 32;

/** Each side signs its own name, so a proof cannot be sent back to the side that made it. */
type Side = "app" | "extension";

export interface Nonces {
  app: string;
  extension: string;
}

const toHex = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

const fromHex = (hex: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));

const importSecret = (secret: string): Promise<CryptoKey> =>
  crypto.subtle.importKey("raw", fromHex(secret), HMAC, false, ["sign", "verify"]);

const signedText = (side: Side, nonces: Nonces): Uint8Array<ArrayBuffer> =>
  new TextEncoder().encode(`${side}:${nonces.app}:${nonces.extension}`);

/** Random hex, for secrets and for the nonces that make every handshake different. */
export const randomHex = (): string => toHex(crypto.getRandomValues(new Uint8Array(SECRET_BYTES)));

/** Shows that `side` knows the secret without sending it. */
export const createProof = async (secret: string, side: Side, nonces: Nonces): Promise<string> => {
  const key = await importSecret(secret);
  return toHex(new Uint8Array(await crypto.subtle.sign(HMAC, key, signedText(side, nonces))));
};

export const isProofValid = async (
  secret: string,
  side: Side,
  nonces: Nonces,
  proof: string,
): Promise<boolean> =>
  crypto.subtle.verify(HMAC, await importSecret(secret), fromHex(proof), signedText(side, nonces));
