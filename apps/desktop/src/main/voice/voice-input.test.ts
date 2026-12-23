import { describe, expect, it } from "vitest";
import type { VoiceSettings } from "@packages/voice/settings";
import { checkVoiceInput, toVoiceDetails } from "./voice-input";

const saved: VoiceSettings = {
  baseUrl: "https://a.example.com/v1",
  modelId: "model",
  secret: "saved-key",
  service: "custom",
  voice: "voice",
};
const input = { ...toVoiceDetails(saved), secret: "" };

describe("voice input", () => {
  it("never shows the key", () => {
    expect(JSON.stringify(toVoiceDetails(saved))).not.toContain("saved-key");
  });

  it("keeps the saved key when the form leaves it empty", () => {
    expect(checkVoiceInput({ ...input, voice: "other" }, saved).data?.secret).toBe("saved-key");
  });

  it("does not send the saved key to another address or service", () => {
    const moved = { ...input, baseUrl: "https://b.example.com/v1" };
    expect(checkVoiceInput(moved, saved).data?.secret).toBe("");
    expect(checkVoiceInput({ ...input, service: "openai" }, saved).success).toBe(false);
  });
});
