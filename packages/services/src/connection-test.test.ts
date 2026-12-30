import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CONNECTION_KINDS, testConnection, type ConnectionTools } from "./connection-test";
import { SERVICE_TYPES } from "./service-types";

const SECRET = "sk-test-secret-value";
const VERTEX_KEY = JSON.stringify({
  // eslint-disable-next-line @typescript-eslint/naming-convention -- the field names of Google's key file
  client_email: "bot@example.com",
  // eslint-disable-next-line @typescript-eslint/naming-convention -- the field names of Google's key file
  private_key: "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----",
  // eslint-disable-next-line @typescript-eslint/naming-convention -- the field names of Google's key file
  project_id: "demo",
});

const fetchMock = vi.fn<typeof fetch>();

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { headers: { "content-type": "application/json" }, status });

const tools = (part: Partial<ConnectionTools> = {}): ConnectionTools => ({
  chromeState: () => "connected",
  findProgram: () => Promise.resolve(true),
  pluginReady: () => Promise.resolve(true),
  vertexToken: () => Promise.resolve("vertex-token"),
  ...part,
});

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("the registry", () => {
  it("has a tester for every service type and the other connections", () => {
    expect(CONNECTION_KINDS).toEqual([...SERVICE_TYPES, "gemini", "flow", "plugin", "postiz"]);
  });
});

describe("API services", () => {
  it("asks Google AI Studio for its models with the key in a header", async () => {
    fetchMock.mockResolvedValue(json({ models: [{ name: "models/gemini" }] }));
    const result = await testConnection({ kind: "google", secret: SECRET }, tools());
    expect(result).toEqual({ message: "Google AI Studio accepted the key.", ok: true });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://generativelanguage.googleapis.com/v1beta/models",
      expect.objectContaining({
        headers: { "x-goog-api-key": SECRET },
        method: "GET",
        redirect: "error",
      }),
    );
  });

  it("asks OpenAI for its models", async () => {
    fetchMock.mockResolvedValue(json({ data: [{ id: "gpt" }] }));
    const result = await testConnection({ kind: "openai", secret: SECRET }, tools());
    expect(result.ok).toBe(true);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://api.openai.com/v1/models");
  });

  it("asks OpenRouter for the key, not the public model list", async () => {
    fetchMock.mockResolvedValue(json({ data: { label: "mine" } }));
    const result = await testConnection({ kind: "openrouter", secret: SECRET }, tools());
    expect(result).toEqual({ message: "OpenRouter accepted the key.", ok: true });
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://openrouter.ai/api/v1/key");
  });

  it("asks a custom address for its models, also without a key", async () => {
    fetchMock.mockResolvedValue(json({ data: [] }));
    const result = await testConnection(
      { baseUrl: "http://localhost:1234/v1", kind: "custom", secret: "" },
      tools(),
    );
    expect(result.ok).toBe(true);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("http://localhost:1234/v1/models");
  });

  it("asks Vertex for publisher models with a token from the service account", async () => {
    fetchMock.mockResolvedValue(json({ publisherModels: [] }));
    const result = await testConnection({ kind: "vertex", secret: VERTEX_KEY }, tools());
    expect(result.ok).toBe(true);
    expect(fetchMock.mock.calls[0]?.[1]).toEqual(
      expect.objectContaining({ headers: { Authorization: "Bearer vertex-token" } }),
    );
  });
});

describe("other connections", () => {
  it("looks for the program of a command and does not run it", async () => {
    const find = vi.fn(() => Promise.resolve(true));
    const result = await testConnection(
      { command: "codex", kind: "command" },
      tools({ findProgram: find }),
    );
    expect(result.message).toContain("did not run");
    expect(find).toHaveBeenCalledWith("codex");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("checks plugin files and does not run the plugin", async () => {
    const ready = vi.fn(() => Promise.resolve(true));
    const result = await testConnection(
      { kind: "plugin", pluginId: "placeholder" },
      tools({ pluginReady: ready }),
    );
    expect(result.message).toContain("did not run");
    expect(ready).toHaveBeenCalledWith("placeholder");
  });

  it.each(["gemini", "flow"] as const)("checks the Chrome extension for %s", async (kind) => {
    const result = await testConnection({ kind }, tools());
    expect(result.ok).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("asks Postiz for its channels", async () => {
    fetchMock.mockResolvedValue(json([]));
    const result = await testConnection({ address: "", key: SECRET, kind: "postiz" }, tools());
    expect(result.ok).toBe(true);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://api.postiz.com/public/v1/integrations");
  });
});

describe("failures", () => {
  it("reports a refused key", async () => {
    fetchMock.mockResolvedValue(json({ error: "no" }, 401));
    const result = await testConnection({ kind: "openai", secret: SECRET }, tools());
    expect(result).toMatchObject({ ok: false, reason: "auth" });
  });

  it("reports a quota or billing refusal", async () => {
    fetchMock.mockResolvedValue(json({ error: "slow down" }, 429));
    const result = await testConnection({ kind: "openai", secret: SECRET }, tools());
    expect(result).toMatchObject({ ok: false, reason: "quota" });
  });

  it("reports a timeout", async () => {
    const timeout = new Error("The operation was aborted");
    timeout.name = "TimeoutError";
    fetchMock.mockRejectedValue(timeout);
    const result = await testConnection({ kind: "openai", secret: SECRET }, tools());
    expect(result).toMatchObject({ ok: false, reason: "timeout" });
  });

  it("reports a local service that is not running", async () => {
    const refused = Object.assign(new TypeError("fetch failed"), {
      cause: Object.assign(new Error("connect"), { code: "ECONNREFUSED" }),
    });
    fetchMock.mockRejectedValue(refused);
    const result = await testConnection(
      { baseUrl: "http://127.0.0.1:1234/v1", kind: "custom", secret: "" },
      tools(),
    );
    expect(result).toMatchObject({ ok: false, reason: "notRunning" });
  });

  it("reports no network", async () => {
    const missing = Object.assign(new TypeError("fetch failed"), {
      cause: Object.assign(new Error("getaddrinfo"), { code: "ENOTFOUND" }),
    });
    fetchMock.mockRejectedValue(missing);
    const result = await testConnection({ kind: "openai", secret: SECRET }, tools());
    expect(result).toMatchObject({ ok: false, reason: "network" });
  });

  it("reports a missing key as invalid configuration", async () => {
    const result = await testConnection({ kind: "google", secret: "" }, tools());
    expect(result).toMatchObject({ ok: false, reason: "config" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports an answer that is not JSON", async () => {
    fetchMock.mockResolvedValue(new Response("<html>", { status: 200 }));
    const result = await testConnection({ kind: "openai", secret: SECRET }, tools());
    expect(result).toMatchObject({ ok: false, reason: "unexpected" });
  });

  it("reports a Chrome extension that is not connected", async () => {
    const result = await testConnection(
      { kind: "gemini" },
      tools({ chromeState: () => "offline" }),
    );
    expect(result).toMatchObject({ ok: false, reason: "notRunning" });
  });

  it("never puts the key in a failure", async () => {
    fetchMock.mockResolvedValue(new Response(`bad key ${SECRET}`, { status: 500 }));
    const result = await testConnection({ kind: "openai", secret: SECRET }, tools());
    expect(JSON.stringify(result)).not.toContain(SECRET);
  });

  it("treats a Google 400 invalid key as a refused key, without raw JSON", async () => {
    fetchMock.mockResolvedValue(
      json(
        {
          error: {
            code: 400,
            details: [{ reason: "API_KEY_INVALID" }],
            message: "API key not valid. Please pass a valid API key.",
            status: "INVALID_ARGUMENT",
          },
        },
        400,
      ),
    );
    const result = await testConnection({ kind: "google", secret: SECRET }, tools());
    expect(result).toMatchObject({ ok: false, reason: "auth" });
    expect(result.message).toContain("API key not valid");
    expect(result.message).not.toContain("{");
    expect(result.message).not.toContain("INVALID_ARGUMENT");
  });

  it("treats an expired key as a refused key", async () => {
    fetchMock.mockResolvedValue(json({ error: { message: "API key expired." } }, 400));
    const result = await testConnection({ kind: "google", secret: SECRET }, tools());
    expect(result).toMatchObject({ ok: false, reason: "auth" });
    expect(result.message).toContain("API key expired.");
  });

  it("treats quota details as a quota failure even when the status is not 429", async () => {
    fetchMock.mockResolvedValue(
      json({ error: { code: "insufficient_quota", message: "You exceeded your quota." } }, 400),
    );
    const result = await testConnection({ kind: "openai", secret: SECRET }, tools());
    expect(result).toMatchObject({ ok: false, reason: "quota" });
    expect(result.message).toContain("You exceeded your quota.");
    expect(result.message).not.toContain("{");
  });

  it("does not show raw JSON for an unexpected status", async () => {
    fetchMock.mockResolvedValue(json({ error: { message: "The model is overloaded." } }, 500));
    const result = await testConnection({ kind: "openai", secret: SECRET }, tools());
    expect(result).toMatchObject({ ok: false, reason: "unexpected" });
    expect(result.message).toContain("The model is overloaded.");
    expect(result.message).not.toContain("{");
  });

  it("reports a Vertex token request that has no network", async () => {
    const missing = Object.assign(new Error("getaddrinfo ENOTFOUND oauth2.googleapis.com"), {
      code: "ENOTFOUND",
    });
    const result = await testConnection(
      { kind: "vertex", secret: VERTEX_KEY },
      tools({ vertexToken: () => Promise.reject(missing) }),
    );
    expect(result).toMatchObject({ ok: false, reason: "network" });
    expect(result.message).not.toContain("refused");
  });

  it("reports a Vertex service account that Google refused", async () => {
    const result = await testConnection(
      { kind: "vertex", secret: VERTEX_KEY },
      tools({ vertexToken: () => Promise.reject(new Error("invalid_grant")) }),
    );
    expect(result).toMatchObject({ ok: false, reason: "auth" });
  });
});

describe("unknown kinds", () => {
  it("tests an unknown kind through the generic model list when it has an address", async () => {
    fetchMock.mockResolvedValue(json({ data: [] }));
    const result = await testConnection(
      { baseUrl: "https://api.example.com/v1", kind: "future", secret: SECRET },
      tools(),
    );
    expect(result.ok).toBe(true);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://api.example.com/v1/models");
  });

  it("fails clearly when an unknown kind has no address", async () => {
    const result = await testConnection({ kind: "future" }, tools());
    expect(result).toMatchObject({
      message: "This kind of connection cannot be tested.",
      ok: false,
      reason: "config",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps address checks for an unknown kind", async () => {
    const result = await testConnection(
      { baseUrl: "http://api.example.com/v1", kind: "future", secret: "" },
      tools(),
    );
    expect(result).toMatchObject({ ok: false, reason: "config" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps address checks for a custom service", async () => {
    const result = await testConnection(
      { baseUrl: "not an address", kind: "custom", secret: "" },
      tools(),
    );
    expect(result).toMatchObject({ ok: false, reason: "config" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
