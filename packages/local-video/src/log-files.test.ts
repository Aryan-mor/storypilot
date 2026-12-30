import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { newLogFile, readNewestLog } from "./log-files";

let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "storypilot-logs-"));
});
afterEach(() => rm(folder, { force: true, recursive: true }));

describe("the logs of the engine", () => {
  it("keeps the newest fifty", async () => {
    for (let minute = 0; minute < 55; minute += 1) {
      await writeFile(await newLogFile(folder, new Date(Date.UTC(2026, 0, 1, 0, minute))), "log");
    }
    const names = (await readdir(folder)).sort();
    expect(names).toHaveLength(50);
    expect(names[0]).toBe("2026-01-01T00-05-00-000Z.log");
  });

  it("shows the end of the newest one", async () => {
    expect(await readNewestLog(folder)).toBe("");
    await writeFile(await newLogFile(folder, new Date(1000)), "old");
    await writeFile(await newLogFile(folder, new Date(2000)), `${"x".repeat(30_000)}the end`);
    const shown = await readNewestLog(folder);
    expect(shown).toHaveLength(20_000);
    expect(shown.endsWith("the end")).toBe(true);
  });
});
