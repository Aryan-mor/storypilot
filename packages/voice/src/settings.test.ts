import { describe, expect, it } from "vitest";
import { voiceSettingsSchema } from "./settings";

const choice = { modelId: "model", voice: "voice" };
const KEY_FILE = `{
  "client_email": "voice@example.iam.gserviceaccount.com",
  "private_key": "-----BEGIN PRIVATE KEY-----",
  "project_id": "example"
}`;
const isValid = (settings: object): boolean =>
  voiceSettingsSchema.safeParse({ ...choice, ...settings }).success;

describe("voiceSettingsSchema", () => {
  it("needs a key for the hosted services", () => {
    expect(isValid({ secret: "key", service: "openrouter" })).toBe(true);
    expect(isValid({ secret: " ", service: "openrouter" })).toBe(false);
  });

  it("accepts only a service account file for Vertex", () => {
    expect(isValid({ secret: KEY_FILE, service: "vertex" })).toBe(true);
    expect(isValid({ secret: "{}", service: "vertex" })).toBe(false);
    expect(isValid({ secret: "not json", service: "vertex" })).toBe(false);
  });

  it("sends keys in plain http only to this computer", () => {
    const custom = { secret: "", service: "custom" };
    expect(isValid({ ...custom, baseUrl: "http://localhost:8880/v1" })).toBe(true);
    expect(isValid({ ...custom, baseUrl: "https://voice.example.com/v1" })).toBe(true);
    expect(isValid({ ...custom, baseUrl: "http://voice.example.com/v1" })).toBe(false);
    expect(isValid({ ...custom, baseUrl: "not an address" })).toBe(false);
  });
});
