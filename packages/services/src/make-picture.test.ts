import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PictureFile } from "@packages/pictures/picture-file";
import { makePicture } from "./make-picture";
import type { Service } from "./settings";

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
const BASE64 = Buffer.from(PNG).toString("base64");
const REFERENCE: PictureFile = { bytes: PNG, mediaType: "image/png" };
const REQUEST = { prompt: "A red boat", shape: "9:16", size: "2k" } as const;
const ID = "3f0c4b1e-8f3a-4c57-9f0e-2d7b8a6c5e41";

const serviceOf = (type: "google" | "openai" | "openrouter"): Service => ({
  id: ID,
  name: "Mine",
  secret: "key",
  type,
});

const pictureAnswer = (data: string): Response =>
  // eslint-disable-next-line @typescript-eslint/naming-convention -- the field name of OpenRouter and OpenAI
  Response.json({ data: [{ b64_json: data }] });
const bodyText = (): string => {
  const { body } = sent();
  return typeof body === "string" ? body : "";
};

const fetchMock = vi.fn<typeof fetch>();
const sent = () => {
  const [url, init] = fetchMock.mock.calls[0] ?? [];
  return {
    body: init?.body,
    url: url instanceof Request ? url.url : String(url),
  };
};
const make = (service: Service, references: PictureFile[] = []) =>
  makePicture(
    service,
    "gemini-model",
    { references, request: REQUEST },
    new AbortController().signal,
  );

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("makePicture through OpenRouter", () => {
  it("sends the shape, size and references, and reads the picture", async () => {
    fetchMock.mockResolvedValue(pictureAnswer(BASE64));
    expect(await make(serviceOf("openrouter"), [REFERENCE])).toEqual(REFERENCE);
    expect(sent().url).toBe("https://openrouter.ai/api/v1/images");
    const reference = `{"image_url":{"url":"data:image/png;base64,${BASE64}"},"type":"image_url"}`;
    expect(bodyText()).toBe(
      `{"aspect_ratio":"9:16","input_references":[${reference}],"model":"gemini-model","prompt":"A red boat","resolution":"2K"}`,
    );
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ redirect: "error" });
  });

  it("passes on the error of the service, and asks only once", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ error: { message: "No credits" } }, { status: 402 }),
    );
    await expect(make(serviceOf("openrouter"))).rejects.toThrow("No credits");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(bodyText()).not.toContain("input_references");
  });

  it("refuses what is not a picture", async () => {
    const text = Buffer.from("<html>").toString("base64");
    fetchMock.mockResolvedValue(pictureAnswer(text));
    await expect(make(serviceOf("openrouter"))).rejects.toThrow("not a PNG, JPEG or WebP");
  });
});

describe("makePicture through the AI SDK", () => {
  it("asks Google for the shape and size, with the references", async () => {
    const inlineData = { data: BASE64, mimeType: "image/png" };
    fetchMock.mockResolvedValue(
      Response.json({ candidates: [{ content: { parts: [{ inlineData }] } }] }),
    );
    expect((await make(serviceOf("google"), [REFERENCE])).mediaType).toBe("image/png");
    expect(sent().url).toContain("/models/gemini-model:generateContent");
    expect(bodyText()).toContain('"aspectRatio":"9:16"');
    expect(bodyText()).toContain('"imageSize":"2K"');
    expect(bodyText()).toContain(BASE64);
  });

  it("asks OpenAI for pixels, whatever the environment says", async () => {
    vi.stubEnv("OPENAI_BASE_URL", "https://other.example.com/v1");
    fetchMock.mockResolvedValue(pictureAnswer(BASE64));
    await make(serviceOf("openai"));
    expect(sent().url).toBe("https://api.openai.com/v1/images/generations");
    expect(bodyText()).toContain('"size":"1152x2048"');
  });

  it("sends references to OpenAI as a form for edits", async () => {
    fetchMock.mockResolvedValue(pictureAnswer(BASE64));
    await make(serviceOf("openai"), [REFERENCE]);
    expect(sent().url).toBe("https://api.openai.com/v1/images/edits");
    expect(sent().body).toBeInstanceOf(FormData);
  });

  it("does not retry a failure", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ error: { message: "Busy", type: "server" } }, { status: 500 }),
    );
    await expect(make(serviceOf("openai"))).rejects.toThrow("Busy");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
