import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { voiceSettingsSchema } from "@packages/voice/settings";
import { speakScene, type Scene } from "@packages/voice/speak-scene";
import { cardNarration } from "../src/card-words";
import { cutRecording, type Clip } from "../src/clip";
import type { Reel } from "../src/reel";
import { renderReel } from "../src/render-reel";

/**
 * Makes a short Persian episode from `1.jpg` to `4.jpg` in the first folder. The second folder keeps
 * the recordings, so only the first run needs a Vertex key in GOOGLE_VERTEX_SA_JSON.
 */
const [imagesDir = ".", outDir = "."] = process.argv.slice(2);
const image = (number: number): string => path.join(imagesDir, `${String(number)}.jpg`);

const LINES = [
  { speaker: "Mina", style: "calm, a little worried", text: "سلام. این نامه بیست سال دیر رسیده." },
  { speaker: "Kaveh", style: "curious", text: "بیست سال؟ از طرف کیه؟" },
  {
    speaker: "Mina",
    style: "quiet, hesitant",
    text: "اسم فرستنده رو ننوشته. به نظرت بازش کنم؟",
  },
  { speaker: "Kaveh", style: "warm, encouraging", text: "بازش کن. من کنارتم." },
  {
    speaker: "Mina",
    style: "shocked, almost whispering",
    text: "باورم نمی‌شه. این دست‌خط خودمه!",
  },
];
const [first = "", second = "", third = "", fourth = "", fifth = ""] = LINES.map(
  ({ text }) => text,
);

const REEL: Reel = {
  card: {
    options: [
      { action: "comment", text: "نامه رو تا آخر بخونه" },
      { action: "comment", text: "همین الان نامه رو بسوزونه" },
    ],
    question: "مینا چی کار کنه؟",
  },
  hook: "نامه‌ای که ۲۰ سال دیر رسید",
  language: "fa",
  shots: [
    { image: image(1), lines: [first], motion: "push_in" },
    { image: image(2), lines: [second, third], motion: "pan_right" },
    { image: image(3), lines: [fourth], motion: "pan_left" },
    { image: image(4), lines: [fifth], motion: "push_in" },
  ],
};

const speak = async (scene: Scene): Promise<Uint8Array> => {
  const settings = voiceSettingsSchema.parse({
    modelId: "gemini-3.8-flash-tts",
    secret: process.env.GOOGLE_VERTEX_SA_JSON,
    service: "vertex",
    voice: "Charon",
  });
  const [recording] = await speakScene(settings, scene);
  if (!recording) {
    throw new Error("The service sent no sound");
  }
  return recording.audio;
};

const savedOrSpoken = async (name: string, scene: Scene): Promise<Uint8Array> => {
  const file = path.join(outDir, name);
  try {
    return await readFile(file);
  } catch {
    const audio = await speak(scene);
    await writeFile(file, audio);
    return audio;
  }
};

const speakLines = async (name: string, scene: Scene): Promise<Clip[]> => {
  const audio = await savedOrSpoken(name, scene);
  const clips = await cutRecording(
    audio,
    scene.lines.map(({ text }) => text),
  );
  if (!clips) {
    throw new Error(`Could not find the lines in ${name}`);
  }
  return clips.map((clip, index) => ({ ...clip, style: scene.lines[index]?.style ?? "" }));
};

await mkdir(outDir, { recursive: true });
const clips = await speakLines("scene.wav", {
  language: "fa-IR",
  lines: LINES,
  voices: { Kaveh: "Charon", Mina: "Kore" },
});
const [card] = await speakLines("card.wav", {
  language: "fa-IR",
  lines: [
    {
      speaker: "narrator",
      style: "friendly and lively, inviting viewers to vote",
      text: cardNarration(REEL.card, REEL.language),
    },
  ],
});
if (!card) {
  throw new Error("The card has no narration");
}

const waiting = [...clips];
const shots = REEL.shots.map(({ lines }) => waiting.splice(0, lines.length));
await renderReel(
  REEL,
  { card, shots },
  {
    fontsDir: path.resolve(import.meta.dirname, "../assets/fonts"),
    output: path.join(outDir, "sample.mp4"),
    workDir: path.join(outDir, "work"),
  },
);
