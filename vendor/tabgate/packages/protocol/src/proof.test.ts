import { describe, expect, it } from "vitest";
import { createProof, isProofValid, randomHex } from "./proof";

const secret = randomHex();
const nonces = { app: randomHex(), extension: randomHex() };

describe("proof", () => {
  it("is accepted for the same secret, side and nonces", async () => {
    const proof = await createProof(secret, "app", nonces);
    expect(await isProofValid(secret, "app", nonces, proof)).toBe(true);
  });

  it.each([
    ["another secret", randomHex(), "app", nonces],
    ["the other side", secret, "extension", nonces],
    ["an older handshake", secret, "app", { ...nonces, app: randomHex() }],
  ] as const)("is refused for %s", async (_name, otherSecret, side, otherNonces) => {
    const proof = await createProof(secret, "app", nonces);
    expect(await isProofValid(otherSecret, side, otherNonces, proof)).toBe(false);
  });
});
