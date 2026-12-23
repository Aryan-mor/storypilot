import type { Channel } from "@packages/protocol/channel";
import type { AppMessage, ExtensionMessage } from "@packages/protocol/messages";
import { createProof, isProofValid, randomHex } from "@packages/protocol/proof";
import { Refusal } from "@packages/protocol/refusal";

export type ExtensionChannel = Channel<ExtensionMessage, AppMessage>;

/**
 * Both sides prove that they know the secret without sending it. The app goes first, so another
 * program that took the port while StoryPilot was closed cannot act as the app.
 */
export const proveBothSides = async (
  channel: ExtensionChannel,
  secret: string,
  extensionNonce: string,
): Promise<void> => {
  const nonces = { app: randomHex(), extension: extensionNonce };
  const proof = await createProof(secret, "app", nonces);
  channel.send({ nonce: nonces.app, proof, type: "challenge" });
  const answer = await channel.receive();
  if (answer.type !== "prove" || !(await isProofValid(secret, "extension", nonces, answer.proof))) {
    throw new Refusal("notPaired");
  }
};
