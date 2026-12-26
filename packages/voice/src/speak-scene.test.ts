import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VoiceSettings } from "./settings";
import { speakScene } from "./speak-scene";

const LINES = [
  { speaker: "Mina", style: "calm", text: "One" },
  { speaker: "Kaveh", text: "Two" },
  { speaker: "Mina", text: "Three" },
];
const WAV = Buffer.from("RIFF0000WAVE");
const choice = { secret: "key", voice: "Kore" };

const geminiAnswer = () => {
  const inlineData = { data: WAV.toString("base64"), mimeType: "audio/wav" };
  return Response.json({ candidates: [{ content: { parts: [{ inlineData }] } }] });
};

const fetchMock = vi.fn<typeof fetch>();
const requests = () =>
  fetchMock.mock.calls.map(([url, init]) => ({
    body: typeof init?.body === "string" ? init.body : "",
    url: url instanceof Request ? url.url : String(url),
  }));

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("speakScene", () => {
  it("speaks a two-person scene in one Gemini request", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(geminiAnswer()));
    const settings: VoiceSettings = {
      ...choice,
      modelId: "gemini-3.8-flash-tts",
      service: "google",
    };
    const recordings = await speakScene(settings, { lines: LINES, voices: { Kaveh: "Charon" } });

    expect(recordings.map(({ lines }) => lines.length)).toEqual([3]);
    expect(requests()).toHaveLength(1);
    expect(requests()[0]?.body).toContain("Charon");
    expect(requests()[0]?.body).toContain("Kore");
  });

  it("speaks several lines of one person in one Gemini request with a single voice", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(geminiAnswer()));
    const settings: VoiceSettings = {
      ...choice,
      modelId: "gemini-3.8-flash-tts",
      service: "google",
    };
    const lines = LINES.filter(({ speaker }) => speaker === "Mina");
    const recordings = await speakScene(settings, { lines, voices: { Mina: "Puck" } });

    expect(recordings.map((recording) => recording.lines.length)).toEqual([2]);
    expect(requests()).toHaveLength(1);
    expect(JSON.parse(requests()[0]?.body ?? "")).toMatchObject({
      contents: [
        { parts: [{ speechMetadata: { style: "calm" }, text: "One" }, { text: "Three" }] },
      ],
      generationConfig: {
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Puck" } } },
      },
    });
    expect(requests()[0]?.body).not.toContain("multiSpeakerVoiceConfig");
  });

  it("hands over each file at once, line by line when asked", async () => {
    fetchMock.mockImplementationOnce(() => Promise.resolve(geminiAnswer()));
    fetchMock.mockImplementationOnce(() => Promise.resolve(new Response("", { status: 429 })));
    const settings: VoiceSettings = {
      ...choice,
      modelId: "gemini-3.8-flash-tts",
      service: "google",
    };
    const arrived: string[] = [];

    const spoken = speakScene(
      settings,
      { lineByLine: true, lines: LINES },
      undefined,
      ({ lines }) => {
        arrived.push(...lines.map(({ text }) => text));
        return Promise.resolve();
      },
    );

    await expect(spoken).rejects.toThrow();
    expect(arrived).toEqual(["One"]);
    expect(requests()).toHaveLength(2);
  });

  it("speaks line by line through OpenRouter, as WAV for Gemini", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(new Response(WAV)));
    const settings: VoiceSettings = {
      ...choice,
      modelId: "google/gemini-3.8-flash-tts",
      service: "openrouter",
    };
    const recordings = await speakScene(settings, { lines: LINES });

    expect(recordings.map(({ lines }) => lines[0]?.text)).toEqual(["One", "Two", "Three"]);
    expect(requests()[0]?.url).toBe("https://openrouter.ai/api/v1/audio/speech");
    expect(requests()[0]?.body).toContain('"response_format":"wav"');
  });

  it("does not ask again after a failure, because each try can cost money", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(new Response("busy", { status: 500 })));
    const settings: VoiceSettings = { ...choice, modelId: "tts", service: "openai" };

    await expect(speakScene(settings, { lines: LINES })).rejects.toThrow();
    expect(requests()).toHaveLength(1);
  });
});
