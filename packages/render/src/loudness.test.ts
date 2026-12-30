import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cutRecording, floatsFromBytes, type Clip } from "./clip";
import { readFfmpegLog, runFfmpeg } from "./ffmpeg";
import { SAMPLE_RATE } from "./format";
import {
  isQuietDelivery,
  LINE_LOUDNESS_LUFS,
  LINE_TRUE_PEAK_DB,
  normalizeClip,
  normalizeVoice,
  QUIET_OFFSET_LU,
  toInt16,
} from "./loudness";

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
const PCM = ["-f", "f32le", "-ac", "1", "-ar", String(SAMPLE_RATE)];
const INTEGRATED = /Integrated loudness:\s+I:\s+(-?inf|-?\d+(?:\.\d+)?)\s+LUFS/u;
const TRUE_PEAK = /True peak:\s+Peak:\s+(-?inf|-?\d+(?:\.\d+)?)\s+dBFS/u;

let folder: string;

const tone = (seconds: number, amplitude: number): Float32Array => {
  const samples = new Float32Array(Math.round(seconds * SAMPLE_RATE));
  for (let index = 0; index < samples.length; index += 1) {
    samples[index] = amplitude * Math.sin((2 * Math.PI * 440 * index) / SAMPLE_RATE);
  }
  return samples;
};

const clipOf = (samples: Float32Array, style = "calm"): Clip => ({
  samples,
  spans: [],
  style,
  text: "One",
});

const measure = async (samples: Float32Array): Promise<{ loudness: number; peak: number }> => {
  const log = await readFfmpegLog(
    [...PCM, "-i", "pipe:0", "-af", "ebur128=peak=true", "-f", "null", "-"],
    {
      input: new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength),
    },
  );
  const loudness = INTEGRATED.exec(log)?.[1];
  const peak = TRUE_PEAK.exec(log)?.[1];
  if (loudness === undefined || peak === undefined) {
    throw new Error("ffmpeg did not measure the line");
  }
  return {
    loudness: loudness === "-inf" ? Number.NEGATIVE_INFINITY : Number(loudness),
    peak: peak === "-inf" ? Number.NEGATIVE_INFINITY : Number(peak),
  };
};

describe("quiet delivery", () => {
  it("reads whisper, hushed, quiet and soft in the app languages", () => {
    expect(isQuietDelivery("almost whispering")).toBe(true);
    expect(isQuietDelivery("quietly, hesitant")).toBe(true);
    expect(isQuietDelivery("hushed")).toBe(true);
    expect(isQuietDelivery("softly")).toBe(true);
    expect(isQuietDelivery("با نجوا")).toBe(true);
    expect(isQuietDelivery("آهسته")).toBe(true);
    expect(isQuietDelivery("flüsternd")).toBe(true);
    expect(isQuietDelivery("leise")).toBe(true);
    expect(isQuietDelivery("fısıldayarak")).toBe(true);
    expect(isQuietDelivery("kısık")).toBe(true);
  });

  it("leaves ordinary delivery at the line target", () => {
    expect(isQuietDelivery("calm and clear")).toBe(false);
    expect(isQuietDelivery("friendly and lively, inviting viewers to vote")).toBe(false);
    expect(isQuietDelivery("آرام")).toBe(false);
  });
});

describe("16-bit conversion", () => {
  it("clamps peaks instead of wrapping them", () => {
    expect([...toInt16(Float32Array.of(1.5, -1.5, 0.5))]).toEqual([32_767, -32_767, 16_384]);
  });
});

describe.skipIf(!hasFfmpeg)("line loudness", () => {
  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), "storypilot-loudness-"));
  });

  afterEach(async () => {
    await rm(folder, { force: true, recursive: true });
  });

  it("raises a quiet line and lowers a loud line to the target", async () => {
    const quiet = await normalizeClip(clipOf(tone(1.2, 0.05)));
    const loud = await normalizeClip(clipOf(tone(1.2, 0.8)));
    expect(quiet.samples.length).toBe(tone(1.2, 0.05).length);
    expect(loud.samples.length).toBe(tone(1.2, 0.8).length);
    expect((await measure(quiet.samples)).loudness).toBeCloseTo(LINE_LOUDNESS_LUFS, 0);
    expect((await measure(loud.samples)).loudness).toBeCloseTo(LINE_LOUDNESS_LUFS, 0);
  }, 30_000);

  it("keeps a whispered line about 2 LU below the others", async () => {
    const spoken = await normalizeClip(clipOf(tone(1.2, 0.2), "calm"));
    const whispered = await normalizeClip(clipOf(tone(1.2, 0.2), "almost whispering"));
    const spokenLevel = (await measure(spoken.samples)).loudness;
    const whisperLevel = (await measure(whispered.samples)).loudness;
    expect(spokenLevel).toBeCloseTo(LINE_LOUDNESS_LUFS, 0);
    expect(whisperLevel).toBeCloseTo(LINE_LOUDNESS_LUFS - QUIET_OFFSET_LU, 0);
  }, 30_000);

  it("normalizes a short line and a line shorter than the meter window", async () => {
    const short = await normalizeClip(clipOf(tone(0.5, 0.1)));
    const tiny = await normalizeClip(clipOf(tone(0.2, 0.1)));
    expect(short.samples.length).toBe(tone(0.5, 0.1).length);
    expect(tiny.samples.length).toBe(tone(0.2, 0.1).length);
    const paddedShort = new Float32Array(Math.round(3 * SAMPLE_RATE));
    for (let index = 0; index < paddedShort.length; index += 1) {
      paddedShort[index] = short.samples[index % short.samples.length] ?? 0;
    }
    const paddedTiny = new Float32Array(Math.round(0.4 * SAMPLE_RATE));
    for (let index = 0; index < paddedTiny.length; index += 1) {
      paddedTiny[index] = tiny.samples[index % tiny.samples.length] ?? 0;
    }
    expect((await measure(paddedShort)).loudness).toBeCloseTo(LINE_LOUDNESS_LUFS, 0);
    expect((await measure(paddedTiny)).loudness).toBeCloseTo(LINE_LOUDNESS_LUFS, 0);
  }, 30_000);

  it("does not turn silence into noise or fail the render", async () => {
    const silent = await normalizeClip(clipOf(new Float32Array(SAMPLE_RATE)));
    const empty = await normalizeClip(clipOf(new Float32Array()));
    expect(silent.samples.every((sample) => sample === 0)).toBe(true);
    expect(empty.samples).toHaveLength(0);
    const voice = await normalizeVoice({
      card: clipOf(new Float32Array(SAMPLE_RATE / 2), "calm and clear"),
      shots: [[clipOf(tone(1, 0.2))]],
    });
    expect(voice.card.samples.every((sample) => sample === 0)).toBe(true);
    expect(
      (await measure(voice.shots[0]?.[0]?.samples ?? new Float32Array())).loudness,
    ).toBeCloseTo(LINE_LOUDNESS_LUFS, 0);
  }, 30_000);

  it("limits true peaks to -1 dBTP without changing duration", async () => {
    const samples = tone(1.2, 0.08);
    samples[2_000] = 1.6;
    samples[2_001] = -1.6;
    const peaked = await normalizeClip(clipOf(samples));
    const measured = await measure(peaked.samples);
    expect(peaked.samples.length).toBe(samples.length);
    expect(measured.peak).toBeLessThanOrEqual(LINE_TRUE_PEAK_DB + 0.1);
    expect(measured.loudness).toBeGreaterThan(LINE_LOUDNESS_LUFS - 3);
  }, 30_000);

  it("stops when the video is cancelled", async () => {
    const stop = new AbortController();
    stop.abort();
    await expect(normalizeClip(clipOf(tone(1, 0.2)), { signal: stop.signal })).rejects.toThrow(
      "aborted",
    );
  });

  it("keeps peaks above 0 dBFS until they are limited", async () => {
    const wav = path.join(folder, "hot.wav");
    await runFfmpeg([
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:duration=1:sample_rate=48000",
      "-af",
      "volume=24dB",
      "-c:a",
      "pcm_f32le",
      wav,
    ]);
    const clips = await cutRecording(await readFile(wav), ["One"]);
    const peakOf = (samples: Float32Array): number => {
      let peak = 0;
      for (const sample of samples) {
        peak = Math.max(peak, Math.abs(sample));
      }
      return peak;
    };
    expect(peakOf(clips?.[0]?.samples ?? new Float32Array())).toBeGreaterThan(1);
    const bytes = await runFfmpeg(["-i", wav, "-f", "f32le", "-ac", "1", "-ar", "48000", "pipe:1"]);
    expect(peakOf(floatsFromBytes(bytes))).toBeGreaterThan(1);
  }, 30_000);
});
