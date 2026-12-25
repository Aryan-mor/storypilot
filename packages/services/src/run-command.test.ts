import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { makePicture } from "./make-picture";
import type { Service } from "./settings";
import { writeAnswer } from "./write-answer";

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const REQUEST = { prompt: 'A "red" boat & calc | %PATH%', shape: "9:16", size: "2k" } as const;

/** Takes what to do from its first argument. */
const SCRIPT = `
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const [mode, place] = process.argv.slice(2);
let input = "";
process.stdin.on("data", (chunk) => (input += chunk));
process.stdin.on("end", () => {
  if (mode === "picture") {
    fs.writeFileSync(place, JSON.stringify({ input, folder: process.cwd(), request: fs.readFileSync("request.json", "utf8") }));
    fs.writeFileSync("picture.png", Buffer.from([${PNG.join(",")}]));
  } else if (mode === "print") {
    process.stdout.write("Printed answer");
  } else if (mode === "fail") {
    process.stderr.write("No quota left");
    process.exit(3);
  } else if (mode === "hang") {
    const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "inherit" });
    fs.writeFileSync(place, JSON.stringify({ child: child.pid, folder: process.cwd() }));
    setInterval(() => {}, 1000);
  }
});
`;

let folder: string;
let script: string;
let note: string;

const commandFor = (mode: string): Service => ({
  command: `"${process.execPath}" "${script}" ${mode} "${note}"`,
  id: "3f0c4b1e-8f3a-4c57-9f0e-2d7b8a6c5e41",
  name: "Script",
  type: "command",
});
const noteSchema = z.record(z.string(), z.unknown());
const readNote = async () => noteSchema.parse(JSON.parse(await readFile(note, "utf8")));
const isRunning = (pid: number): boolean => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};
const answer = (mode: string) =>
  writeAnswer(
    commandFor(mode),
    "",
    { previous: [], prompt: "Write" },
    new AbortController().signal,
  );

beforeAll(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "storypilot-command-test-"));
  script = path.join(folder, "script.cjs");
  note = path.join(folder, "note.json");
  await writeFile(script, SCRIPT);
});
afterAll(() => rm(folder, { force: true, maxRetries: 10, recursive: true }));

describe("a command", () => {
  it("gets the request unchanged on its input, and returns a picture", async () => {
    const picture = await makePicture(
      commandFor("picture"),
      "",
      { references: [{ bytes: Uint8Array.from(PNG), mediaType: "image/png" }], request: REQUEST },
      new AbortController().signal,
    );
    expect(picture.mediaType).toBe("image/png");
    const seen = await readNote();
    expect(seen.input).toContain(REQUEST.prompt);
    expect(seen.input).toContain("reference-1.png");
    expect(JSON.parse(String(seen.request))).toEqual({
      ...REQUEST,
      references: ["reference-1.png"],
      version: 1,
      work: "picture",
    });
    await expect(readdir(String(seen.folder))).rejects.toThrow("ENOENT");
  });

  it("can print its answer", async () => {
    expect(await answer("print")).toBe("Printed answer");
  });

  it("shows why it failed", async () => {
    await expect(answer("fail")).rejects.toThrow("No quota left");
  });

  it("is ended with everything that it started when the user stops", async () => {
    await rm(note, { force: true });
    const stop = new AbortController();
    const running = writeAnswer(
      commandFor("hang"),
      "",
      { previous: [], prompt: "Write" },
      stop.signal,
    );
    const seen = await vi.waitFor(readNote, { timeout: 10_000 });
    stop.abort();
    await expect(running).rejects.toThrow("stopped");
    await vi.waitFor(() => {
      expect(isRunning(Number(seen.child))).toBe(false);
    });
    await expect(readdir(String(seen.folder))).rejects.toThrow("ENOENT");
  }, 20_000);
});
