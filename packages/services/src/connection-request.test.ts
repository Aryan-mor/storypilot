import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getForTest, knownNetworkFailure } from "./connection-request";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("getForTest", () => {
  it("classifies a Google invalid-key body as auth and keeps the readable sentence", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: 400,
            details: [{ reason: "API_KEY_INVALID" }],
            message: "API key not valid. Please pass a valid API key.",
            status: "INVALID_ARGUMENT",
          },
        }),
        { status: 400 },
      ),
    );
    const result = await getForTest({
      secrets: ["dummy"],
      url: "https://generativelanguage.googleapis.com/v1beta/models",
    });
    expect(result).toMatchObject({ ok: false, reason: "auth" });
    expect(result).toHaveProperty(
      "message",
      expect.stringContaining("API key not valid. Please pass a valid API key."),
    );
    expect(JSON.stringify(result)).not.toContain("INVALID_ARGUMENT");
  });

  it("classifies billing details on a 403 as quota", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ error: { message: "Billing is not enabled." } }), {
        status: 403,
      }),
    );
    const result = await getForTest({ secrets: [], url: "https://api.example.com/v1/models" });
    expect(result).toMatchObject({ ok: false, reason: "quota" });
    expect(result).toHaveProperty("message", expect.stringContaining("Billing is not enabled."));
  });
});

describe("knownNetworkFailure", () => {
  it("reports a missing host as a network failure", () => {
    const missing = Object.assign(new Error("getaddrinfo ENOTFOUND oauth2.googleapis.com"), {
      code: "ENOTFOUND",
    });
    expect(knownNetworkFailure(missing, "https://oauth2.googleapis.com/token", [])).toMatchObject({
      ok: false,
      reason: "network",
    });
  });

  it("leaves an authentication error alone", () => {
    expect(
      knownNetworkFailure(new Error("invalid_grant"), "https://oauth2.googleapis.com/token", []),
    ).toBeUndefined();
  });
});
