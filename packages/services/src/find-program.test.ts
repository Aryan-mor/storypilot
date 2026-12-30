import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { findProgram, programOf } from "./find-program";

describe("programOf", () => {
  it("takes the first word, or a quoted path", () => {
    expect(programOf("codex --quiet")).toBe("codex");
    expect(programOf('"C:\\Program Files\\app.exe" --flag')).toBe("C:\\Program Files\\app.exe");
  });
});

describe("findProgram", () => {
  it("finds a program by its path and does not run it", async () => {
    const folder = await mkdtemp(path.join(tmpdir(), "storypilot-program-"));
    const file = path.join(folder, process.platform === "win32" ? "tool.exe" : "tool");
    await writeFile(file, "");
    expect(await findProgram(`"${file}" --help`)).toBe(true);
    expect(await findProgram(path.join(folder, "missing-tool"))).toBe(false);
  });
});
