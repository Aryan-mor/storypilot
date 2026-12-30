import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readWangpFolder, WANGP_COMMIT } from "./wangp-folder";

let folder: string;

const write = async (name: string, text = ""): Promise<void> => {
  const file = path.join(folder, name);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, text);
};
const python = process.platform === "win32" ? "Scripts/python.exe" : "bin/python";

const writeWangp = async (): Promise<void> => {
  await write("wgp.py");
  await write(".git/HEAD", "ref: refs/heads/main\n");
  await write(".git/refs/heads/main", `${WANGP_COMMIT}\n`);
  await write(`.venv/${python}`);
  await write("ckpts/ltx-2.5-22b-distilled_diffusion_model_int8_convrot.safetensors");
  await write("ckpts/gemma4-12b-ltx-v1/gemma4-12b-ltx-v1_int8_convrot.safetensors");
};

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "storypilot-wangp-folder-"));
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(folder, { force: true, recursive: true });
});

describe("a folder of WanGP", () => {
  it("is taken with the tested version, its Python and the model", async () => {
    await writeWangp();
    const found = await readWangpFolder(folder);
    expect(path.relative(folder, found.python)).toBe(path.normalize(`.venv/${python}`));
  });

  it("is taken when git keeps its branches in one file, or stands on a commit", async () => {
    await writeWangp();
    await rm(path.join(folder, ".git/refs"), { recursive: true });
    await write(".git/packed-refs", `# pack-refs\n${WANGP_COMMIT} refs/heads/main\n`);
    await expect(readWangpFolder(folder)).resolves.toBeDefined();
    await write(".git/HEAD", `${WANGP_COMMIT}\n`);
    await expect(readWangpFolder(folder)).resolves.toBeDefined();
  });

  it("is refused in another version, with the way back", async () => {
    await writeWangp();
    await write(".git/refs/heads/main", "1234567890abcdef1234567890abcdef12345678\n");
    await expect(readWangpFolder(folder)).rejects.toThrow(
      /is version 1234567.*git checkout 2f8de1a/,
    );
  });

  it.each([
    ["wgp.py", "not a folder of WanGP"],
    [".git", "has no known version"],
    [".venv", "no Python"],
    ["ckpts", "not downloaded yet"],
  ])("is refused without %s", async (name, problem) => {
    await writeWangp();
    await rm(path.join(folder, name), { recursive: true });
    await expect(readWangpFolder(folder)).rejects.toThrow(problem);
  });

  it("is refused when it is gone or in OneDrive", async () => {
    await expect(readWangpFolder(path.join(folder, "gone"))).rejects.toThrow("no longer there");
    await writeWangp();
    vi.stubEnv("OneDrive", path.dirname(folder));
    await expect(readWangpFolder(folder)).rejects.toThrow("OneDrive");
  });
});
